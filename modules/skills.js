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

  const SKILL_CATALOG = [
    // 1. Criação & 3D (Roblox / Pipeline)
    { id: 'vfx-lab', num: '01', name: 'VFX Lab', category: 'creation-3d', group: 'roblox', desc: 'Planejador de ParticleEmitter, Beam, Trail, Attachments, cor, Rate, Lifetime e geração de estrutura Luau para o ROBLOX EXPERT.' },
    { id: 'animation-lab', num: '02', name: 'Animation Studio', category: 'creation-3d', group: 'roblox', desc: 'Planejamento R6/R15, poses, keyframes, eventos, timing e scripts de reprodução no Roblox Studio.' },
    { id: 'blender-pipeline', num: '03', name: 'Blender 3D Pipeline', category: 'creation-3d', group: 'roblox', desc: 'Guia e checklist técnico de modelagem, rigging, escala (studs), UV/texturas PBR, exportação FBX/GLB e gerador de script Python bpy.' },
    { id: 'holo-designer', num: '04', name: 'Holo Designer', category: 'creation-3d', group: 'design', desc: 'Prototipagem visual de painéis, menus e HUDs Roblox com exportação para Data Archive.' },
    { id: 'simulation-lab', num: '05', name: 'Simulation Lab', category: 'creation-3d', group: 'roblox', desc: 'Simulador determinístico de combate DPS/TTK e curva de progressão para balanceamento.' },
    { id: 'game-designer', num: '06', name: 'Game Designer & Test Lab', category: 'creation-3d', group: 'roblox', desc: 'Balanceamento de mecânicas, revisão de código de segurança, Bug Hunter e testes unitários.' },

    // 2. Código & Engenharia
    { id: 'code-diff', num: '07', name: 'Code Diff Visualizer', category: 'code-eng', group: 'dev', desc: 'Comparação linha a linha entre versões de script (Versão A vs Versão B) com análise de impacto pelo REVIEWER.' },
    { id: 'data-archive', num: '08', name: 'Data Archive', category: 'code-eng', group: 'data', desc: 'Acervo pessoal com categorias (Luau, JS/TS, Design, Docs, Logs), etiquetas, busca, Exportar JSON e Importar JSON.' },
    { id: 'flow-builder', num: '09', name: 'Flow Builder', category: 'code-eng', group: 'dev', desc: 'Construtor visual de fluxogramas (Eventos, Condições, Ações) com rastreamento lógico.' },
    { id: 'knowledge-cards', num: '10', name: 'Knowledge Cards', category: 'code-eng', group: 'data', desc: 'Cartões de conhecimento interativos vinculados a projetos e respostas do chat.' },
    { id: 'code-converter', num: '11', name: 'Code Converter', category: 'code-eng', group: 'dev', desc: 'Conversor estrutural entre Luau, JavaScript e Python com avisos técnicos.' },
    { id: 'format-engine', num: '12', name: 'Format Engine', category: 'code-eng', group: 'dev', desc: 'Validador e formatador de JSON, Markdown e código com restauração segura.' },

    // 3. Gestão & Contexto
    { id: 'missions', num: '13', name: 'Missões Inteligentes (Mission Mode)', category: 'management', group: 'project', desc: 'Criação e acompanhamento de tarefas em etapas vinculadas a projetos e agentes (PLANNER / ROBLOX EXPERT).' },
    { id: 'projects', num: '14', name: 'Projetos & Digital Twin', category: 'management', group: 'project', desc: 'Organização de projetos Roblox e engenharia com mapa temporal e especificações técnicas.' },
    { id: 'temporal-map', num: '15', name: 'Temporal Project Map', category: 'management', group: 'project', desc: 'Linha do tempo cronológica de etapas e marcos reais dos projetos.' },
    { id: 'project-scanner', num: '16', name: 'Project Scanner', category: 'management', group: 'roblox', desc: 'Analisa arquivos enviados localmente sem executar e gera mapa estrutural de dependências.' },
    { id: 'project-pulse', num: '17', name: 'Project Pulse', category: 'management', group: 'project', desc: 'Painel de saúde real dos projetos baseado em tarefas e erros registrados.' },
    { id: 'universal-translator', num: '18', name: 'Universal Translator', category: 'management', group: 'ai', desc: 'Tradutor técnico que preserva variáveis/código com glossário Luau e IA.' },
    { id: 'memory', num: '19', name: 'Memória Persistente', category: 'management', group: 'core', desc: 'Gestão de contexto salvo, preferências e decisões de arquitetura.' },

    // 4. Visão & Automação
    { id: 'olho', num: '20', name: 'OLHO & Visão de Tela', category: 'vision-auto', group: 'roblox', desc: 'Controles rápidos de captura e análise visual multimodal (prints, fotos e quadros).' },
    { id: 'command-matrix', num: '21', name: 'Command Matrix (/)', category: 'vision-auto', group: 'core', desc: 'Paleta de comandos rápida (Cmd+K / /) para abrir qualquer módulo, skill ou ação instantaneamente.' },
    { id: 'audio-reactor', num: '22', name: 'Audio Reactor', category: 'vision-auto', group: 'media', desc: 'Espectro visual Web Audio com captura autorizada do microfone ou tom local.' },
    { id: 'idea-constellation', num: '23', name: 'Idea Constellation', category: 'vision-auto', group: 'design', desc: 'Mapa visual interativo de ideias conectadas a projetos e scripts.' },
    { id: 'custom-deck', num: '24', name: 'Custom Deck', category: 'vision-auto', group: 'core', desc: 'Painel personalizável com widgets e atalhos salvos por layout.' },
    { id: 'backup-protocol', num: '25', name: 'Backup Protocol', category: 'vision-auto', group: 'core', desc: 'Exportação e restauração validada de histórico, memória, projetos e archive.' },
    { id: 'signal-center', num: '26', name: 'Signal Center', category: 'vision-auto', group: 'core', desc: 'Central de alertas, falhas, eventos de missão e notificações do sistema.' },
    { id: 'adaptive-interface', num: '27', name: 'Adaptive Interface', category: 'vision-auto', group: 'core', desc: 'Detecção de tela, densidade de layout e adaptação mobile/tablet/desktop.' },
  ];

  let audioCtx = null;
  let audioStream = null;
  let audioRaf = null;

  function stopAudioReactor() {
    if (audioRaf) cancelAnimationFrame(audioRaf);
    audioRaf = null;
    if (audioStream) {
      audioStream.getTracks().forEach((t) => t.stop());
      audioStream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  }

  function mountSkillsHub(container, api) {
    if (!container) return;
    const state = api.getState();
    const activeSkill = state.activeSkillId;

    if (activeSkill) {
      const def = SKILL_CATALOG.find((s) => s.id === activeSkill);
      if (def) {
        renderSkillWorkspace(container, def, api);
        return;
      }
    }

    const filter = state.skillFilter || 'all';
    const query = (state.skillSearch || '').trim().toLocaleLowerCase('pt-BR');
    const favs = new Set(state.favoriteSkills || []);

    const items = SKILL_CATALOG.filter((s) => {
      if (filter === 'fav' && !favs.has(s.id)) return false;
      if (filter !== 'all' && filter !== 'fav' && s.category !== filter && s.group !== filter) return false;
      if (query && !s.name.toLocaleLowerCase('pt-BR').includes(query) && !s.desc.toLocaleLowerCase('pt-BR').includes(query)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">STUDIO & SKILLS · ECOSSISTEMA MODULAR</p>
          <h1>Central de Studio & Skills</h1>
          <p class="module-sub">Organizado por categorias dedicadas: Criação 3D & Roblox, Código & Engenharia, Gestão & Contexto e Visão & Automação.</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" id="openCmdMatrixBtn" type="button">Abrir Command Matrix (/)</button>
          <button class="secondary-btn" data-nav="central" type="button">Voltar ao Início</button>
        </div>
      </div>

      <div class="skills-toolbar">
        <input id="skillSearchInput" type="search" value="${esc(state.skillSearch || '')}" placeholder="Pesquisar ferramentas, labs e skills…" aria-label="Pesquisar habilidades">
        <div class="seg-tabs" role="tablist">
          <button class="seg-tab ${filter === 'all' ? 'active' : ''}" data-sk-f="all" type="button">Todas (${SKILL_CATALOG.length})</button>
          <button class="seg-tab ${filter === 'creation-3d' ? 'active' : ''}" data-sk-f="creation-3d" type="button">1. Criação & 3D (Roblox)</button>
          <button class="seg-tab ${filter === 'code-eng' ? 'active' : ''}" data-sk-f="code-eng" type="button">2. Código & Engenharia</button>
          <button class="seg-tab ${filter === 'management' ? 'active' : ''}" data-sk-f="management" type="button">3. Gestão & Contexto</button>
          <button class="seg-tab ${filter === 'vision-auto' ? 'active' : ''}" data-sk-f="vision-auto" type="button">4. Visão & Automação</button>
          <button class="seg-tab ${filter === 'fav' ? 'active' : ''}" data-sk-f="fav" type="button">★ Favoritas (${favs.size})</button>
        </div>
      </div>

      <div class="skills-grid">
        ${items.map((s) => `
          <article class="skill-card">
            <div class="skill-top">
              <span class="skill-num">${esc(s.num)}</span>
              <button class="fav-btn ${favs.has(s.id) ? 'active' : ''}" data-fav-skill="${s.id}" type="button" aria-label="Favoritar ${esc(s.name)}">${favs.has(s.id) ? '★' : '☆'}</button>
            </div>
            <h3>${esc(s.name)}</h3>
            <p>${esc(s.desc)}</p>
            <button class="primary-btn skill-open-btn" data-open-skill="${s.id}" type="button">Abrir ferramenta</button>
          </article>
        `).join('')}
      </div>
    `;

    container.querySelector('#openCmdMatrixBtn').onclick = () => api.openCommandMatrix();
    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');
    container.querySelector('#skillSearchInput').oninput = (e) => {
      api.setSkillSearch(e.target.value);
      mountSkillsHub(container, api);
    };
    container.querySelectorAll('[data-sk-f]').forEach((b) => {
      b.onclick = () => { api.setSkillFilter(b.dataset.skF); mountSkillsHub(container, api); };
    });
    container.querySelectorAll('[data-fav-skill]').forEach((b) => {
      b.onclick = () => { api.toggleFavoriteSkill(b.dataset.favSkill); mountSkillsHub(container, api); };
    });
    container.querySelectorAll('[data-open-skill]').forEach((b) => {
      b.onclick = () => api.openSkill(b.dataset.openSkill);
    });
  }

  function renderSkillWorkspace(container, def, api) {
    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">${esc(def.num)} · SKILL INTEGRADA</p>
          <h1>${esc(def.name)}</h1>
          <p class="module-sub">${esc(def.desc)}</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" id="backToSkills" type="button">← Todas as Skills</button>
          <button class="secondary-btn" id="backToCentral" type="button">Voltar à Central</button>
        </div>
      </div>
      <div id="skillWorkspaceBody" class="skill-workspace"></div>
    `;

    container.querySelector('#backToSkills').onclick = () => {
      stopAudioReactor();
      api.openSkill(null);
    };
    container.querySelector('#backToCentral').onclick = () => {
      stopAudioReactor();
      api.navigate('central');
    };

    const body = container.querySelector('#skillWorkspaceBody');
    const handlers = {
      'command-matrix': renderCommandMatrixSkill,
      'holo-designer': renderHoloDesigner,
      'code-diff': renderCodeDiff,
      'data-archive': renderDataArchive,
      'temporal-map': renderTemporalMap,
      'simulation-lab': renderSimulationLab,
      'flow-builder': renderFlowBuilder,
      'universal-translator': renderUniversalTranslator,
      'knowledge-cards': renderKnowledgeCards,
      'format-engine': renderFormatEngine,
      'project-pulse': renderProjectPulse,
      'audio-reactor': renderAudioReactor,
      'adaptive-interface': renderAdaptiveInterface,
      'backup-protocol': renderBackupProtocol,
      'signal-center': renderSignalCenter,
      'idea-constellation': renderIdeaConstellation,
      'code-converter': renderCodeConverter,
      'custom-deck': renderCustomDeck,
      'project-scanner': renderProjectScanner,
      'vfx-lab': renderVfxLab,
      'animation-lab': renderAnimationLab,
      'blender-pipeline': renderBlenderPipeline,
      'game-designer': renderGameDesignerLab,
      'missions': (b) => {
        b.innerHTML = `<section class="holo-panel"><h3>Missões Inteligentes (Mission Mode)</h3><p class="panel-note">Criação e acompanhamento de tarefas em etapas vinculadas a projetos e agentes.</p><button class="primary-btn" id="openMissBtn" type="button">Abrir Módulo de Missões →</button></section>`;
        b.querySelector('#openMissBtn').onclick = () => api.navigate('missions');
      },
      'projects': (b) => {
        b.innerHTML = `<section class="holo-panel"><h3>Projetos & Digital Twin</h3><p class="panel-note">Gestão de projetos, especificações técnicas e scanners.</p><button class="primary-btn" id="openProjBtn" type="button">Abrir Módulo de Projetos →</button></section>`;
        b.querySelector('#openProjBtn').onclick = () => api.navigate('projects');
      },
      'memory': (b) => {
        b.innerHTML = `<section class="holo-panel"><h3>Memória Persistente</h3><p class="panel-note">Contexto salvo, preferências do usuário e diretrizes de arquitetura.</p><button class="primary-btn" id="openMemBtn" type="button">Abrir Memória Persistente →</button></section>`;
        b.querySelector('#openMemBtn').onclick = () => api.navigate('memory');
      },
      'olho': (b) => {
        b.innerHTML = `<section class="holo-panel"><h3>OLHO & Visão de Tela</h3><p class="panel-note">Análise visual multimodal e captura de tela manual.</p><button class="primary-btn" id="openOlhoBtn" type="button">Abrir Módulo OLHO →</button></section>`;
        b.querySelector('#openOlhoBtn').onclick = () => api.navigate('olho');
      },
    };

    (handlers[def.id] || renderDataArchive)(body, api);
  }

  // 01. COMMAND MATRIX
  function renderCommandMatrixSkill(body, api) {
    const state = api.getState();
    const custom = state.customCommands || [];
    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Executar Command Matrix</h3>
          <p class="panel-note">Pressione a tecla <code>/</code> fora de campos de texto ou clique abaixo para abrir a paleta instantânea.</p>
          <button class="primary-btn" id="launchPalette" type="button">Abrir Paleta de Comandos (/)</button>
          <h4 style="margin-top:16px">Atalhos Personalizados</h4>
          <div class="form-row">
            <input id="cmdTitle" placeholder="Nome do comando (ex.: Abrir Lua Diff)">
            <select id="cmdTarget">
              ${SKILL_CATALOG.map((s) => `<option value="skill:${s.id}">Abrir Skill: ${esc(s.name)}</option>`).join('')}
              <option value="nav:chat">Ir para Chat</option>
              <option value="nav:system">Ir para System Manager</option>
              <option value="action:verify">Executar Verificar Sistema</option>
            </select>
            <button class="primary-btn" id="addCustomCmd" type="button">Criar Atalho</button>
          </div>
        </section>
        <section class="holo-panel">
          <h3>Comandos Salvos (${custom.length})</h3>
          <div class="list-stack">
            ${custom.length === 0 ? '<p class="empty-msg">Nenhum comando personalizado criado.</p>' : custom.map((c, idx) => `
              <div class="check-row">
                <span>${esc(c.label)} <small class="tone-muted">(${esc(c.target)})</small></span>
                <div class="inline-btns">
                  <button class="secondary-btn" data-run-cmd="${idx}" type="button">Executar</button>
                  <button class="danger-btn" data-del-cmd="${idx}" type="button">Excluir</button>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
    body.querySelector('#launchPalette').onclick = () => api.openCommandMatrix();
    body.querySelector('#addCustomCmd').onclick = () => {
      const label = body.querySelector('#cmdTitle').value.trim();
      const target = body.querySelector('#cmdTarget').value;
      if (!label) return api.toast('Informe o nome do comando.');
      api.addCustomCommand(label, target);
      renderCommandMatrixSkill(body, api);
    };
    body.querySelectorAll('[data-run-cmd]').forEach((b) => {
      b.onclick = () => api.runCommandTarget(custom[Number(b.dataset.runCmd)].target);
    });
    body.querySelectorAll('[data-del-cmd]').forEach((b) => {
      b.onclick = () => { api.deleteCustomCommand(Number(b.dataset.delCmd)); renderCommandMatrixSkill(body, api); };
    });
  }

  // 02. HOLO DESIGNER
  function renderHoloDesigner(body, api) {
    const state = api.getState();
    const elements = state.holoElements || [
      { id: 'h1', type: 'header', label: 'HUD DE COMBATE ROBLOX', w: 100, color: '#2ac8ff' },
      { id: 'h2', type: 'bar', label: 'Vida do Jogador (HP)', w: 60, color: '#34d399' },
      { id: 'h3', type: 'button', label: 'Ativar Habilidade [Q]', w: 40, color: '#38bdf8' },
    ];
    if (!state.holoElements) api.setHoloElements(elements);

    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Construtor de Protótipo</h3>
          <div class="form-grid">
            <label>Tipo de Elemento
              <select id="hdType">
                <option value="header">Cabeçalho / Painel</option>
                <option value="bar">Barra de Status / Vida</option>
                <option value="button">Botão Interativo</option>
                <option value="card">Card de Dados</option>
              </select>
            </label>
            <label>Rótulo
              <input id="hdLabel" placeholder="Ex.: Barra de Energia" value="Novo Painel">
            </label>
            <label>Largura (%)
              <input id="hdWidth" type="number" min="20" max="100" value="50">
            </label>
            <label>Cor Neon
              <input id="hdColor" type="color" value="#2ac8ff">
            </label>
          </div>
          <div class="panel-actions">
            <button class="primary-btn" id="hdAdd" type="button">Adicionar Elemento</button>
            <button class="secondary-btn" id="hdSaveArchive" type="button">Salvar no Data Archive</button>
            <button class="secondary-btn" id="hdExportHtml" type="button">Exportar HTML</button>
            <button class="danger-btn" id="hdClear" type="button">Limpar Canvas</button>
          </div>
        </section>

        <section class="holo-panel">
          <h3>Prévia Holográfica (${elements.length} itens)</h3>
          <div class="holo-preview-stage">
            ${elements.length === 0 ? '<p class="empty-msg">Canvas vazio. Adicione elementos à esquerda.</p>' : elements.map((el, idx) => `
              <div class="holo-proto-item type-${esc(el.type)}" style="width:${Math.min(100, Math.max(20, Number(el.w || 50)))}%;border-color:${esc(el.color)}">
                <span>${esc(el.label)}</span>
                <button class="tiny-del" data-hd-del="${idx}" type="button" aria-label="Remover elemento">×</button>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    body.querySelector('#hdAdd').onclick = () => {
      const next = [...elements, {
        id: `h-${Date.now()}`,
        type: body.querySelector('#hdType').value,
        label: body.querySelector('#hdLabel').value.trim() || 'Elemento',
        w: Number(body.querySelector('#hdWidth').value || 50),
        color: body.querySelector('#hdColor').value || '#2ac8ff',
      }];
      api.setHoloElements(next);
      renderHoloDesigner(body, api);
    };
    body.querySelectorAll('[data-hd-del]').forEach((b) => {
      b.onclick = () => {
        const next = elements.filter((_, i) => i !== Number(b.dataset.hdDel));
        api.setHoloElements(next);
        renderHoloDesigner(body, api);
      };
    });
    body.querySelector('#hdSaveArchive').onclick = () => {
      api.saveToArchive({
        title: `Protótipo Holo (${elements.length} elementos)`,
        category: 'Design',
        tags: ['holo-designer', 'ui'],
        content: JSON.stringify(elements, null, 2),
      });
      api.toast('Protótipo salvo no Data Archive!');
    };
    body.querySelector('#hdExportHtml').onclick = () => {
      const html = elements.map((el) => `<div style="width:${el.w}%;border:1px solid ${el.color};padding:10px;margin:6px 0;">${esc(el.label)}</div>`).join('\n');
      api.downloadText(`holo-prototype-${Date.now()}.html`, `<div style="background:#050b16;color:#e9f5ff;padding:20px;font-family:sans-serif">\n${html}\n</div>`, 'text/html');
    };
    body.querySelector('#hdClear').onclick = () => { api.setHoloElements([]); renderHoloDesigner(body, api); };
  }

  // 03. CODE DIFF VISUALIZER
  function renderCodeDiff(body, api) {
    const state = api.getState();
    const archive = state.archive || [];
    const oldVal = state.diffLeft ?? 'local Players = game:GetService("Players")\nlocal function onJoin(player)\n  print("Entrou:", player.Name)\nend';
    const newVal = state.diffRight ?? 'local Players = game:GetService("Players")\nlocal function onJoin(player: Player)\n  print("Jogador autenticado:", player.UserId)\nend';
    const diff = root.OrionCore.computeLineDiff(oldVal, newVal);

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Comparador Linha a Linha</h3>
          <div class="inline-btns">
            ${archive.length ? `
              <select id="diffLoadArchive" aria-label="Carregar código do Data Archive">
                <option value="">Carregar do Data Archive para Direita…</option>
                ${archive.map((a, i) => `<option value="${i}">${esc(a.title)}</option>`).join('')}
              </select>
            ` : ''}
            <button class="primary-btn" id="diffExplainAi" type="button">Analisar Impacto com REVIEWER</button>
          </div>
        </div>
        <div class="split-2">
          <label>Versão Original (A)
            <textarea id="diffA" rows="8" class="mono-area">${esc(oldVal)}</textarea>
          </label>
          <label>Versão Modificada (B)
            <textarea id="diffB" rows="8" class="mono-area">${esc(newVal)}</textarea>
          </label>
        </div>
        <div class="diff-summary">
          <span class="tone-ok">+${diff.added} adicionada(s)</span> ·
          <span class="tone-err">-${diff.removed} removida(s)</span> ·
          <span class="tone-muted">${diff.unchanged} igual(is)</span>
        </div>
        <div class="diff-view" role="region" aria-label="Resultado do diff">
          ${diff.ops.map((op) => `
            <div class="diff-line diff-${op.type}">
              <span class="diff-ln tabular-nums">${op.lineA ?? ''}</span>
              <span class="diff-ln tabular-nums">${op.lineB ?? ''}</span>
              <span class="diff-sign">${op.type === 'add' ? '+' : (op.type === 'del' ? '-' : ' ')}</span>
              <code>${esc(op.text)}</code>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    const aEl = body.querySelector('#diffA');
    const bEl = body.querySelector('#diffB');
    const update = () => {
      api.setDiffInputs(aEl.value, bEl.value);
      renderCodeDiff(body, api);
    };
    aEl.onchange = update;
    bEl.onchange = update;
    const sel = body.querySelector('#diffLoadArchive');
    if (sel) {
      sel.onchange = () => {
        if (sel.value === '') return;
        const item = archive[Number(sel.value)];
        if (item) {
          api.setDiffInputs(aEl.value, item.content);
          renderCodeDiff(body, api);
        }
      };
    }
    body.querySelector('#diffExplainAi').onclick = () => {
      api.sendPromptToChat(`Analise as diferenças entre estas duas versões de código, apontando riscos e impacto:\n\n--- ORIGINAL ---\n${aEl.value.slice(0, 3500)}\n\n--- MODIFICADA ---\n${bEl.value.slice(0, 3500)}`, 'reviewer');
    };
  }

  // 04. DATA ARCHIVE
  function renderDataArchive(body, api) {
    const state = api.getState();
    const items = state.archive || [];
    const q = (state.archiveSearch || '').trim().toLocaleLowerCase('pt-BR');
    const cat = state.archiveCat || 'all';
    const filtered = items.filter((it) => (cat === 'all' || it.category === cat)
      && (!q || it.title.toLocaleLowerCase('pt-BR').includes(q) || it.content.toLocaleLowerCase('pt-BR').includes(q) || (it.tags || []).join(' ').toLocaleLowerCase('pt-BR').includes(q)));

    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Novo Item no Archive</h3>
          <label>Título <input id="arcTitle" placeholder="Ex.: Sistema de Inventário Luau"></label>
          <div class="form-grid">
            <label>Categoria
              <select id="arcCat">
                <option>Luau</option><option>JS/TS</option><option>Design</option><option>Docs</option><option>Logs</option>
              </select>
            </label>
            <label>Etiquetas (vírgula) <input id="arcTags" placeholder="roblox, server, v1"></label>
          </div>
          <label>Conteúdo
            <textarea id="arcContent" rows="6" class="mono-area" placeholder="Cole código, documento ou notas…"></textarea>
          </label>
          <div class="panel-actions">
            <button class="primary-btn" id="arcSaveBtn" type="button">Guardar no Archive</button>
            <button class="secondary-btn" id="arcExportBtn" type="button">Exportar JSON</button>
            <label class="secondary-btn file-btn">Importar JSON<input id="arcImportInput" type="file" accept=".json,application/json" hidden></label>
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Acervo (${filtered.length}/${items.length})</h3>
            <input id="arcSearch" type="search" value="${esc(state.archiveSearch || '')}" placeholder="Filtrar archive…">
          </div>
          <div class="list-stack">
            ${filtered.length === 0 ? '<p class="empty-msg">Nenhum arquivo arquivado ainda.</p>' : filtered.map((it) => `
              <article class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(it.title)}</strong>
                  <span class="tone-muted">${esc(it.category)} · ${new Date(it.createdAt).toLocaleDateString('pt-BR')}</span>
                </div>
                <pre class="mini-pre">${esc(it.content.slice(0, 220))}${it.content.length > 220 ? '…' : ''}</pre>
                <div class="inline-btns">
                  <button class="secondary-btn" data-arc-diff="${it.id}" type="button">Abrir no Diff</button>
                  <button class="secondary-btn" data-arc-fmt="${it.id}" type="button">Formatar</button>
                  <button class="danger-btn" data-arc-del="${it.id}" type="button">Excluir</button>
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    body.querySelector('#arcSaveBtn').onclick = () => {
      const title = body.querySelector('#arcTitle').value.trim();
      const content = body.querySelector('#arcContent').value;
      if (!title || !content.trim()) return api.toast('Informe título e conteúdo.');
      api.saveToArchive({
        title,
        category: body.querySelector('#arcCat').value,
        tags: body.querySelector('#arcTags').value.split(',').map((t) => t.trim()).filter(Boolean),
        content,
      });
      renderDataArchive(body, api);
    };
    body.querySelector('#arcSearch').oninput = (e) => {
      api.setArchiveSearch(e.target.value);
      renderDataArchive(body, api);
    };
    body.querySelector('#arcExportBtn').onclick = () => api.downloadJson(`nexus-archive-${Date.now()}.json`, items);
    body.querySelector('#arcImportInput').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!Array.isArray(parsed)) throw new Error('Esperado array de itens.');
        api.importArchiveItems(parsed);
        renderDataArchive(body, api);
      } catch (err) {
        api.toast(`Falha na importação: ${err.message}`);
      }
    };
    body.querySelectorAll('[data-arc-diff]').forEach((b) => {
      b.onclick = () => {
        const found = items.find((x) => x.id === b.dataset.arcDiff);
        if (found) {
          api.setDiffInputs(found.content, found.content);
          api.openSkill('code-diff');
        }
      };
    });
    body.querySelectorAll('[data-arc-fmt]').forEach((b) => {
      b.onclick = () => {
        const found = items.find((x) => x.id === b.dataset.arcFmt);
        if (found) {
          api.setFormatInput(found.content);
          api.openSkill('format-engine');
        }
      };
    });
    body.querySelectorAll('[data-arc-del]').forEach((b) => {
      b.onclick = () => { api.deleteArchiveItem(b.dataset.arcDel); renderDataArchive(body, api); };
    });
  }

  // 05. TEMPORAL PROJECT MAP
  function renderTemporalMap(body, api) {
    const state = api.getState();
    const projects = state.projects || [];
    const milestones = state.milestones || [];

    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Adicionar Marco Real</h3>
          <label>Projeto
            <select id="tmProj">
              <option value="geral">Geral / Plataforma</option>
              ${projects.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
            </select>
          </label>
          <label>Marco / Entrega <input id="tmTitle" placeholder="Ex.: Sistema de Combate Server-Authoritative"></label>
          <label>Data <input id="tmDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
          <button class="primary-btn" id="tmAddBtn" type="button">Registrar Marco</button>
        </section>

        <section class="holo-panel">
          <h3>Linha do Tempo (${milestones.length} marcos)</h3>
          <div class="timeline-list">
            ${milestones.length === 0 ? '<p class="empty-msg">Nenhum marco registrado. Adicione etapas reais dos seus projetos.</p>' : [...milestones].sort((a, b) => a.date.localeCompare(b.date)).map((m) => `
              <div class="timeline-node ${m.done ? 'done' : ''}">
                <button class="tiny-check" data-tm-toggle="${m.id}" type="button">${m.done ? '✓' : '○'}</button>
                <div>
                  <strong class="tabular-nums">${esc(m.date)} · ${esc(m.title)}</strong>
                  <div class="tone-muted">${esc(projects.find((p) => p.id === m.projectId)?.name || 'Geral')}</div>
                </div>
                <button class="tiny-del" data-tm-del="${m.id}" type="button">×</button>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    body.querySelector('#tmAddBtn').onclick = () => {
      const title = body.querySelector('#tmTitle').value.trim();
      if (!title) return api.toast('Informe o título do marco.');
      api.addMilestone({
        projectId: body.querySelector('#tmProj').value,
        title,
        date: body.querySelector('#tmDate').value || new Date().toISOString().slice(0, 10),
      });
      renderTemporalMap(body, api);
    };
    body.querySelectorAll('[data-tm-toggle]').forEach((b) => {
      b.onclick = () => { api.toggleMilestone(b.dataset.tmToggle); renderTemporalMap(body, api); };
    });
    body.querySelectorAll('[data-tm-del]').forEach((b) => {
      b.onclick = () => { api.deleteMilestone(b.dataset.tmDel); renderTemporalMap(body, api); };
    });
  }

  // 06. SIMULATION LAB
  function renderSimulationLab(body, api) {
    const state = api.getState();
    const simType = state.simType || 'combat';
    const params = state.simParams || { damage: 30, cooldown: 0.7, critChance: 0.2, critMult: 1.75, targetHp: 500, baseXp: 100, growth: 1.25, maxLevel: 20, xpPerMinute: 60 };
    const result = root.OrionCore.runSimulation(simType, params);

    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <div class="seg-tabs">
            <button class="seg-tab ${simType === 'combat' ? 'active' : ''}" data-sim-type="combat" type="button">Combate DPS / TTK</button>
            <button class="seg-tab ${simType === 'progression' ? 'active' : ''}" data-sim-type="progression" type="button">Curva de Progressão XP</button>
          </div>
          ${simType === 'combat' ? `
            <div class="form-grid">
              <label>Dano Base <input id="spDmg" type="number" value="${params.damage}"></label>
              <label>Cooldown (s) <input id="spCd" type="number" step="0.05" value="${params.cooldown}"></label>
              <label>Chance Crítico (0-1) <input id="spCrit" type="number" step="0.05" min="0" max="1" value="${params.critChance}"></label>
              <label>Multiplicador Crítico <input id="spMult" type="number" step="0.1" value="${params.critMult}"></label>
              <label>HP do Alvo <input id="spHp" type="number" value="${params.targetHp}"></label>
            </div>
          ` : `
            <div class="form-grid">
              <label>XP Base Nível 1 <input id="spBaseXp" type="number" value="${params.baseXp}"></label>
              <label>Fator Crescimento <input id="spGrowth" type="number" step="0.05" value="${params.growth}"></label>
              <label>Nível Máximo <input id="spMaxLvl" type="number" value="${params.maxLevel}"></label>
              <label>XP / Minuto <input id="spXpMin" type="number" value="${params.xpPerMinute}"></label>
            </div>
          `}
          <button class="primary-btn" id="runSimBtn" type="button">Executar Simulação</button>
          <p class="panel-note">${esc(result.disclaimer)}</p>
        </section>

        <section class="holo-panel">
          <h3>Resultados da Simulação</h3>
          <div class="holo-grid-2">
            ${Object.entries(result.summary).map(([k, v]) => `
              <div class="holo-card"><span class="card-kicker">${esc(k)}</span><strong class="card-metric tabular-nums">${esc(v)}</strong></div>
            `).join('')}
          </div>
          ${result.warnings.map((w) => `<div class="warn-box">▲ ${esc(w)}</div>`).join('')}
          <canvas id="simCanvas" width="460" height="170" class="sim-canvas" aria-label="Gráfico de simulação"></canvas>
        </section>
      </div>
    `;

    const canvas = body.querySelector('#simCanvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pts = result.timeline;
    if (pts.length > 1) {
      const yKey = simType === 'combat' ? 'hp' : 'totalXp';
      const maxY = Math.max(1, ...pts.map((p) => p[yKey]));
      ctx.strokeStyle = '#2ac8ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = 16 + (idx / (pts.length - 1)) * (canvas.width - 32);
        const y = canvas.height - 18 - (p[yKey] / maxY) * (canvas.height - 36);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    body.querySelectorAll('[data-sim-type]').forEach((b) => {
      b.onclick = () => { api.setSimState(b.dataset.simType, params); renderSimulationLab(body, api); };
    });
    body.querySelector('#runSimBtn').onclick = () => {
      const next = { ...params };
      if (simType === 'combat') {
        next.damage = Number(body.querySelector('#spDmg').value);
        next.cooldown = Number(body.querySelector('#spCd').value);
        next.critChance = Number(body.querySelector('#spCrit').value);
        next.critMult = Number(body.querySelector('#spMult').value);
        next.targetHp = Number(body.querySelector('#spHp').value);
      } else {
        next.baseXp = Number(body.querySelector('#spBaseXp').value);
        next.growth = Number(body.querySelector('#spGrowth').value);
        next.maxLevel = Number(body.querySelector('#spMaxLvl').value);
        next.xpPerMinute = Number(body.querySelector('#spXpMin').value);
      }
      api.setSimState(simType, next);
      renderSimulationLab(body, api);
    };
  }

  // 07. FLOW BUILDER
  function renderFlowBuilder(body, api) {
    const state = api.getState();
    const flows = state.flows || [{
      id: 'default-flow',
      name: 'Fluxo RemoteEvent Seguro',
      nodes: [
        { id: 'n1', type: 'Evento', label: 'Client FireServer', x: 30, y: 40 },
        { id: 'n2', type: 'Condição', label: 'Validar Cooldown + Distância', x: 240, y: 40 },
        { id: 'n3', type: 'Ação', label: 'Aplicar Dano no Servidor', x: 460, y: 40 },
      ],
      edges: [['n1', 'n2'], ['n2', 'n3']],
    }];
    if (!state.flows?.length) api.setFlows(flows);
    const activeFlow = flows[0];

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>${esc(activeFlow.name)}</h3>
          <div class="inline-btns">
            <select id="fbNodeType">
              <option>Evento</option><option>Condição</option><option>Ação</option><option>Resultado</option>
            </select>
            <input id="fbNodeLabel" placeholder="Descrição do nó…">
            <button class="primary-btn" id="fbAddNode" type="button">+ Nó</button>
            <button class="secondary-btn" id="fbExportJson" type="button">Exportar JSON</button>
          </div>
        </div>
        <div class="flow-stage" id="flowStage">
          <svg class="flow-wires" viewBox="0 0 740 320" preserveAspectRatio="none">
            ${activeFlow.edges.map(([fromId, toId]) => {
              const a = activeFlow.nodes.find((n) => n.id === fromId);
              const b = activeFlow.nodes.find((n) => n.id === toId);
              if (!a || !b) return '';
              return `<line x1="${a.x + 80}" y1="${a.y + 32}" x2="${b.x + 80}" y2="${b.y + 32}" stroke="#2ac8ff" stroke-width="2" />`;
            }).join('')}
          </svg>
          ${activeFlow.nodes.map((n, idx) => `
            <div class="flow-node" data-flow-node="${n.id}" style="left:${n.x}px;top:${n.y}px">
              <small>${esc(n.type)}</small>
              <strong>${esc(n.label)}</strong>
              <div class="flow-node-btns">
                <button data-mv-x="${idx}" type="button" title="Mover →">→</button>
                <button data-mv-y="${idx}" type="button" title="Mover ↓">↓</button>
                <button data-del-fn="${idx}" type="button" title="Remover">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    body.querySelector('#fbAddNode').onclick = () => {
      const label = body.querySelector('#fbNodeLabel').value.trim();
      if (!label) return api.toast('Informe o rótulo do nó.');
      const type = body.querySelector('#fbNodeType').value;
      const prev = activeFlow.nodes[activeFlow.nodes.length - 1];
      const newId = `n-${Date.now()}`;
      activeFlow.nodes.push({
        id: newId,
        type,
        label,
        x: ((activeFlow.nodes.length * 170) % 540) + 25,
        y: activeFlow.nodes.length > 2 ? 160 : 40,
      });
      if (prev) activeFlow.edges.push([prev.id, newId]);
      api.setFlows(flows);
      renderFlowBuilder(body, api);
    };
    body.querySelectorAll('[data-mv-x]').forEach((b) => {
      b.onclick = () => {
        const n = activeFlow.nodes[Number(b.dataset.mvX)];
        n.x = (n.x + 60) % 560;
        api.setFlows(flows);
        renderFlowBuilder(body, api);
      };
    });
    body.querySelectorAll('[data-mv-y]').forEach((b) => {
      b.onclick = () => {
        const n = activeFlow.nodes[Number(b.dataset.mvY)];
        n.y = (n.y + 50) % 230;
        api.setFlows(flows);
        renderFlowBuilder(body, api);
      };
    });
    body.querySelectorAll('[data-del-fn]').forEach((b) => {
      b.onclick = () => {
        const removed = activeFlow.nodes.splice(Number(b.dataset.delFn), 1)[0];
        if (removed) activeFlow.edges = activeFlow.edges.filter(([a, c]) => a !== removed.id && c !== removed.id);
        api.setFlows(flows);
        renderFlowBuilder(body, api);
      };
    });
    body.querySelector('#fbExportJson').onclick = () => api.downloadJson(`nexus-flow-${Date.now()}.json`, activeFlow);
  }

  // 08. UNIVERSAL TRANSLATOR
  function renderUniversalTranslator(body, api) {
    const GLOSSARY = [
      ['RemoteEvent', 'Canal cliente ↔ servidor assíncrono no Roblox (sempre validar no servidor).'],
      ['Debounce', 'Trava temporal para evitar disparos repetidos de um evento ou toque.'],
      ['Server-Authoritative', 'Modelo onde o servidor valida e decide estado, nunca o LocalScript.'],
      ['TweenService', 'Serviço de interpolação suave de propriedades no Roblox Studio.'],
    ];
    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Tradutor Técnico Preserva-Código</h3>
          <div class="form-grid">
            <label>Idioma de Destino
              <select id="trLang">
                <option value="Português (BR)">Português (BR)</option>
                <option value="English">English</option>
                <option value="Español">Español</option>
              </select>
            </label>
            <label class="check-inline"><input id="trKeepCode" type="checkbox" checked> Preservar nomes de variáveis e funções</label>
          </div>
          <textarea id="trInput" rows="7" placeholder="Cole texto técnico, documentação ou comentários de script…"></textarea>
          <button class="primary-btn" id="trRunBtn" type="button">Traduzir via RESEARCHER</button>
          <div id="trOutput" class="tr-output"></div>
        </section>

        <section class="holo-panel">
          <h3>Glossário Técnico Offline (Roblox & Engenharia)</h3>
          <div class="list-stack">
            ${GLOSSARY.map(([term, def]) => `<div class="gloss-item"><strong>${esc(term)}</strong><p>${esc(def)}</p></div>`).join('')}
          </div>
        </section>
      </div>
    `;

    body.querySelector('#trRunBtn').onclick = async () => {
      const txt = body.querySelector('#trInput').value.trim();
      if (!txt) return api.toast('Insira o texto para traduzir.');
      const lang = body.querySelector('#trLang').value;
      const keep = body.querySelector('#trKeepCode').checked;
      const outEl = body.querySelector('#trOutput');
      outEl.textContent = 'Traduzindo via backend…';
      const prompt = `Traduza o conteúdo técnico abaixo para ${lang}. ${keep ? 'Preserve rigorosamente nomes de variáveis, funções, APIs e blocos de código.' : ''} Explique brevemente termos difíceis se houver:\n\n${txt}`;
      const reply = await api.askAiDirect(prompt, 'researcher');
      outEl.textContent = reply;
    };
  }

  // 09. KNOWLEDGE CARDS
  function renderKnowledgeCards(body, api) {
    const state = api.getState();
    const cards = state.cards || [];
    const q = (state.cardSearch || '').trim().toLocaleLowerCase('pt-BR');
    const filtered = cards.filter((c) => !q || c.title.toLocaleLowerCase('pt-BR').includes(q) || c.body.toLocaleLowerCase('pt-BR').includes(q) || (c.topic || '').toLocaleLowerCase('pt-BR').includes(q));

    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Novo Cartão de Conhecimento</h3>
          <label>Título / Conceito <input id="kcTitle" placeholder="Ex.: Como evitar exploits em RemoteEvent"></label>
          <label>Assunto / Projeto <input id="kcTopic" placeholder="Roblox Security"></label>
          <label>Resumo Técnico <textarea id="kcBody" rows="5" placeholder="Explicação concisa para consulta rápida…"></textarea></label>
          <button class="primary-btn" id="kcAddBtn" type="button">Salvar Cartão</button>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Cartões (${filtered.length})</h3>
            <input id="kcSearch" type="search" value="${esc(state.cardSearch || '')}" placeholder="Buscar cartões…">
          </div>
          <div class="list-stack">
            ${filtered.length === 0 ? '<p class="empty-msg">Nenhum cartão salvo. Você também pode salvar respostas do Chat diretamente como cartão!</p>' : filtered.map((c) => `
              <article class="knowledge-card">
                <div class="panel-head-row">
                  <strong>${esc(c.title)}</strong>
                  <span class="tone-muted">${esc(c.topic || 'Geral')}</span>
                </div>
                <p>${esc(c.body)}</p>
                <button class="danger-btn" data-kc-del="${c.id}" type="button">Excluir</button>
              </article>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    body.querySelector('#kcAddBtn').onclick = () => {
      const title = body.querySelector('#kcTitle').value.trim();
      const bodyText = body.querySelector('#kcBody').value.trim();
      if (!title || !bodyText) return api.toast('Preencha título e resumo.');
      api.addKnowledgeCard({ title, topic: body.querySelector('#kcTopic').value.trim() || 'Geral', body: bodyText });
      renderKnowledgeCards(body, api);
    };
    body.querySelector('#kcSearch').oninput = (e) => { api.setCardSearch(e.target.value); renderKnowledgeCards(body, api); };
    body.querySelectorAll('[data-kc-del]').forEach((b) => {
      b.onclick = () => { api.deleteKnowledgeCard(b.dataset.kcDel); renderKnowledgeCards(body, api); };
    });
  }

  // 10. FORMAT ENGINE
  function renderFormatEngine(body, api) {
    const state = api.getState();
    const val = state.formatInput ?? '{\n "nexus": "orion",  "modules": [ "chat","olho" ]\n}';
    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Formatador & Validador</h3>
          <div class="inline-btns">
            <select id="fmtMode">
              <option value="json-pretty">JSON Formatado (2 espaços)</option>
              <option value="json-sort">JSON Chaves Ordenadas</option>
              <option value="json-minify">JSON Minificado</option>
              <option value="markdown">Markdown Normalizado</option>
              <option value="code">Código (Luau / JS)</option>
            </select>
            <button class="primary-btn" id="fmtRun" type="button">Formatar</button>
            <button class="secondary-btn" id="fmtRestore" type="button">Restaurar Original</button>
          </div>
        </div>
        <textarea id="fmtArea" rows="12" class="mono-area">${esc(val)}</textarea>
        <p id="fmtStatus" class="panel-note"></p>
      </section>
    `;

    const area = body.querySelector('#fmtArea');
    const status = body.querySelector('#fmtStatus');
    let snapshot = area.value;

    body.querySelector('#fmtRun').onclick = () => {
      snapshot = area.value;
      api.setFormatInput(snapshot);
      try {
        const res = root.OrionCore.formatContent(area.value, body.querySelector('#fmtMode').value);
        area.value = res.output;
        status.textContent = res.note;
        status.className = 'panel-note tone-ok';
      } catch (err) {
        status.textContent = `Erro de validação: ${err.message}`;
        status.className = 'panel-note tone-err';
      }
    };
    body.querySelector('#fmtRestore').onclick = () => {
      area.value = snapshot;
      status.textContent = 'Conteúdo restaurado para o estado anterior.';
      status.className = 'panel-note';
    };
  }

  // 11. PROJECT PULSE
  function renderProjectPulse(body, api) {
    const state = api.getState();
    const projects = state.projects || [];
    const missions = state.missions || [];

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Saúde Real dos Projetos</h3>
          <button class="primary-btn" data-nav="projects" type="button">Gerenciar Projetos</button>
        </div>
        <p class="panel-note">Baseado apenas em missões e tarefas registradas; projetos sem tarefas exibem "Sem métricas de tarefa".</p>
        <div class="skills-grid">
          ${projects.length === 0 ? '<p class="empty-msg">Nenhum projeto criado ainda. Crie seu primeiro projeto na aba Projetos.</p>' : projects.map((p) => {
            const linked = missions.filter((m) => m.projectId === p.id);
            const steps = linked.reduce((a, m) => a + (m.steps?.length || 0), 0);
            const done = linked.reduce((a, m) => a + (m.steps?.filter((s) => s.done).length || 0), 0);
            const ratio = steps > 0 ? `${done}/${steps} etapas (${Math.round((done / steps) * 100)}%)` : 'Sem métricas de tarefa';
            return `
              <article class="skill-card">
                <span class="skill-num">${esc(p.stack || 'Roblox')}</span>
                <h3>${esc(p.name)}</h3>
                <p>${esc(p.notes || 'Sem descrição.')}</p>
                <div class="tone-ok">${esc(ratio)}</div>
                <div class="card-meta">Atualizado: ${new Date(p.updatedAt || Date.now()).toLocaleDateString('pt-BR')}</div>
                <button class="secondary-btn" data-open-proj="${esc(p.id)}" type="button">Abrir Projeto</button>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    `;
    body.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => api.navigate(b.dataset.nav); });
    body.querySelectorAll('[data-open-proj]').forEach((b) => {
      b.onclick = () => { api.setActiveProject(b.dataset.openProj); api.navigate('projects'); };
    });
  }

  // 12. AUDIO REACTOR
  function renderAudioReactor(body, api) {
    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Espectro Reativo de Áudio</h3>
          <div class="inline-btns">
            <button class="primary-btn" id="arMicBtn" type="button">Ativar Microfone (Permissão)</button>
            <button class="secondary-btn" id="arToneBtn" type="button">Testar Tom Local</button>
            <button class="danger-btn" id="arStopBtn" type="button">Parar Captura</button>
          </div>
        </div>
        <p id="arStatus" class="panel-note">Captura inativa. Nenhum áudio é gravado ou enviado ao servidor.</p>
        <canvas id="arCanvas" width="760" height="220" class="sim-canvas" aria-label="Espectro de áudio"></canvas>
      </section>
    `;

    const canvas = body.querySelector('#arCanvas');
    const ctx = canvas.getContext('2d');
    const status = body.querySelector('#arStatus');

    function drawSpectrum(analyser) {
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        if (!audioCtx) return;
        analyser.getByteFrequencyData(data);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const bars = 48;
        const bw = canvas.width / bars;
        let energySum = 0;
        for (let i = 0; i < bars; i++) {
          const v = data[i * 2] || 0;
          energySum += v;
          const h = (v / 255) * (canvas.height - 24);
          ctx.fillStyle = `rgba(42, 200, 255, ${0.4 + (v / 255) * 0.6})`;
          ctx.fillRect(i * bw + 2, canvas.height - h - 10, bw - 4, h);
        }
        api.pulseGlobe('listening', Math.min(1, energySum / (bars * 160)));
        audioRaf = requestAnimationFrame(loop);
      };
      loop();
    }

    body.querySelector('#arMicBtn').onclick = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = 'Microfone não suportado neste navegador/contexto.';
        return;
      }
      stopAudioReactor();
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        const src = audioCtx.createMediaStreamSource(audioStream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        status.textContent = '● Captura local de microfone ativa (somente visualização).';
        status.className = 'panel-note tone-ok';
        drawSpectrum(analyser);
      } catch (err) {
        status.textContent = `Permissão negada ou indisponível: ${err.message}`;
        status.className = 'panel-note tone-err';
      }
    };

    body.querySelector('#arToneBtn').onclick = () => {
      stopAudioReactor();
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      osc.type = 'sine';
      osc.frequency.value = 220;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(analyser);
      analyser.connect(audioCtx.destination);
      osc.start();
      status.textContent = '● Tom de calibração local ativo (220 Hz).';
      status.className = 'panel-note tone-ok';
      drawSpectrum(analyser);
      setTimeout(() => {
        if (audioCtx) {
          stopAudioReactor();
          api.pulseGlobe('idle', 0);
          status.textContent = 'Tom de calibração finalizado.';
          status.className = 'panel-note';
        }
      }, 3000);
    };

    body.querySelector('#arStopBtn').onclick = () => {
      stopAudioReactor();
      api.pulseGlobe('idle', 0);
      status.textContent = 'Captura encerrada.';
      status.className = 'panel-note';
    };
  }

  // 13. ADAPTIVE INTERFACE
  function renderAdaptiveInterface(body, api) {
    const state = api.getState();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const device = w < 720 ? 'Mobile / Android' : (w < 1100 ? 'Tablet' : 'Desktop Wide');
    const density = state.hudConfig?.density || 'padrao';

    body.innerHTML = `
      <section class="holo-panel">
        <h3>Inteligência de Viewport & Densidade</h3>
        <div class="holo-grid-3">
          <div class="holo-card"><span class="card-kicker">Resolução Atual</span><strong class="card-metric tabular-nums">${w} × ${h}px</strong></div>
          <div class="holo-card"><span class="card-kicker">Classe Detectada</span><strong class="card-metric">${device}</strong></div>
          <div class="holo-card"><span class="card-kicker">Toque / Reduced Motion</span><strong class="card-metric">${('ontouchstart' in window) ? 'Touch' : 'Pointer'} · ${window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Reduzido' : 'Fluido'}</strong></div>
        </div>
        <label>Densidade da Interface
          <select id="aiDensity">
            <option value="compacto" ${density === 'compacto' ? 'selected' : ''}>Compacto (mais informação na tela)</option>
            <option value="padrao" ${density === 'padrao' ? 'selected' : ''}>Padrão Equilibrado</option>
            <option value="expandido" ${density === 'expandido' ? 'selected' : ''}>Expandido (toque confortável)</option>
          </select>
        </label>
      </section>
    `;

    body.querySelector('#aiDensity').onchange = (e) => {
      api.updateHudConfig({ density: e.target.value });
      api.toast(`Densidade ajustada para ${e.target.value}.`);
    };
  }

  // 14. BACKUP PROTOCOL
  function renderBackupProtocol(body, api) {
    const state = api.getState();
    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Exportar Backup Seletivo</h3>
          <p class="panel-note">Gere um arquivo <code>.json</code> verificado com os módulos escolhidos.</p>
          <div class="check-stack">
            <label><input type="checkbox" id="bkConv" checked> Conversas (${state.conversations.length})</label>
            <label><input type="checkbox" id="bkMem" checked> Memória (${state.memory.length})</label>
            <label><input type="checkbox" id="bkProj" checked> Projetos & Marcos (${state.projects.length})</label>
            <label><input type="checkbox" id="bkMiss" checked> Missões (${state.missions.length})</label>
            <label><input type="checkbox" id="bkArc" checked> Data Archive & Cards (${(state.archive || []).length + (state.cards || []).length})</label>
          </div>
          <button class="primary-btn" id="bkExportNow" type="button">Baixar Backup (.json)</button>
        </section>

        <section class="holo-panel">
          <h3>Validar & Restaurar Backup</h3>
          <p class="panel-note">Todo arquivo é validado antes de restaurar; conflitos são informados e exigem confirmação explícita.</p>
          <label class="secondary-btn file-btn">Selecionar Arquivo de Backup<input id="bkImportFile" type="file" accept=".json,application/json" hidden></label>
          <div id="bkReport" class="panel-note" style="margin-top:12px"></div>
        </section>
      </div>
    `;

    body.querySelector('#bkExportNow').onclick = () => {
      api.exportBackupBundle({
        conversations: body.querySelector('#bkConv').checked,
        memory: body.querySelector('#bkMem').checked,
        projects: body.querySelector('#bkProj').checked,
        missions: body.querySelector('#bkMiss').checked,
        archive: body.querySelector('#bkArc').checked,
      });
    };

    body.querySelector('#bkImportFile').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rep = body.querySelector('#bkReport');
      try {
        const parsed = JSON.parse(await f.text());
        const check = root.OrionCore.validateBackupBundle(parsed);
        if (!check.valid) {
          rep.textContent = `Arquivo rejeitado: ${check.reason}`;
          rep.className = 'panel-note tone-err';
          return;
        }
        rep.innerHTML = `Backup válido (${esc(check.sections.join(', '))}). Exportado em: ${esc(check.exportedAt || 'desconhecida')}. <button class="primary-btn" id="bkConfirmRestore" type="button">Confirmar Restauração</button>`;
        rep.querySelector('#bkConfirmRestore').onclick = () => {
          if (!confirm('A restauração irá sobrescrever as seções presentes no backup. Continuar?')) return;
          api.restoreBackupBundle(parsed);
          renderBackupProtocol(body, api);
        };
      } catch (err) {
        rep.textContent = `Erro ao ler JSON: ${err.message}`;
        rep.className = 'panel-note tone-err';
      }
    };
  }

  // 15. SIGNAL CENTER
  function renderSignalCenter(body, api) {
    const state = api.getState();
    const signals = state.signals || [];
    const filter = state.signalFilter || 'all';
    const filtered = signals.filter((s) => filter === 'all' || (filter === 'important' && s.level === 'important') || (filter === 'common' && s.level !== 'important'));

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Central de Notificações (${signals.filter((s) => !s.read).length} não lidas)</h3>
          <div class="inline-btns">
            <select id="sigFilter">
              <option value="all" ${filter === 'all' ? 'selected' : ''}>Todas</option>
              <option value="important" ${filter === 'important' ? 'selected' : ''}>Importantes</option>
              <option value="common" ${filter === 'common' ? 'selected' : ''}>Comuns</option>
            </select>
            <button class="secondary-btn" id="sigReadAll" type="button">Marcar Todas Lidas</button>
          </div>
        </div>
        <div class="list-stack">
          ${filtered.length === 0 ? '<p class="empty-msg">Nenhum sinal registrado.</p>' : filtered.map((s) => `
            <div class="signal-item ${s.read ? 'read' : ''} ${s.level === 'important' ? 'important' : ''}">
              <div>
                <strong>${s.level === 'important' ? '▲ ' : '● '}${esc(s.title)}</strong>
                <div class="mod-desc">${esc(s.message)} · ${new Date(s.at).toLocaleString('pt-BR')}</div>
              </div>
              <div class="inline-btns">
                ${!s.read ? `<button class="secondary-btn" data-sig-read="${s.id}" type="button">Lida</button>` : ''}
                <button class="danger-btn" data-sig-del="${s.id}" type="button">Remover</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    body.querySelector('#sigFilter').onchange = (e) => { api.setSignalFilter(e.target.value); renderSignalCenter(body, api); };
    body.querySelector('#sigReadAll').onclick = () => { api.markAllSignalsRead(); renderSignalCenter(body, api); };
    body.querySelectorAll('[data-sig-read]').forEach((b) => { b.onclick = () => { api.markSignalRead(b.dataset.sigRead); renderSignalCenter(body, api); }; });
    body.querySelectorAll('[data-sig-del]').forEach((b) => { b.onclick = () => { api.deleteSignal(b.dataset.sigDel); renderSignalCenter(body, api); }; });
  }

  // 16. IDEA CONSTELLATION
  function renderIdeaConstellation(body, api) {
    const state = api.getState();
    const map = state.constellation || {
      nodes: [
        { id: 'i1', label: 'Sistema de Combate R15', x: 80, y: 60 },
        { id: 'i2', label: 'VFX Impacto Ciano', x: 300, y: 120 },
      ],
      links: [['i1', 'i2']],
    };
    if (!state.constellation) api.setConstellation(map);

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Mapa Visual de Ideias (${map.nodes.length} nós)</h3>
          <div class="inline-btns">
            <input id="icLabel" placeholder="Nova ideia ou conceito…">
            <button class="primary-btn" id="icAdd" type="button">+ Ideia</button>
          </div>
        </div>
        <div class="flow-stage" id="constStage">
          <svg class="flow-wires" viewBox="0 0 740 320" preserveAspectRatio="none">
            ${map.links.map(([aId, bId]) => {
              const a = map.nodes.find((n) => n.id === aId);
              const b = map.nodes.find((n) => n.id === bId);
              if (!a || !b) return '';
              return `<line x1="${a.x + 70}" y1="${a.y + 24}" x2="${b.x + 70}" y2="${b.y + 24}" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="4 4" />`;
            }).join('')}
          </svg>
          ${map.nodes.map((n, i) => `
            <div class="flow-node idea-node" style="left:${n.x}px;top:${n.y}px">
              <strong>${esc(n.label)}</strong>
              <div class="flow-node-btns">
                <button data-ic-mv="${i}" type="button" title="Mover">↗</button>
                <button data-ic-del="${i}" type="button" title="Remover">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    body.querySelector('#icAdd').onclick = () => {
      const label = body.querySelector('#icLabel').value.trim();
      if (!label) return;
      const prev = map.nodes[map.nodes.length - 1];
      const id = `i-${Date.now()}`;
      map.nodes.push({ id, label, x: 40 + ((map.nodes.length * 140) % 520), y: 40 + ((map.nodes.length * 55) % 210) });
      if (prev) map.links.push([prev.id, id]);
      api.setConstellation(map);
      renderIdeaConstellation(body, api);
    };
    body.querySelectorAll('[data-ic-mv]').forEach((b) => {
      b.onclick = () => {
        const n = map.nodes[Number(b.dataset.icMv)];
        n.x = (n.x + 70) % 540;
        n.y = (n.y + 40) % 220;
        api.setConstellation(map);
        renderIdeaConstellation(body, api);
      };
    });
    body.querySelectorAll('[data-ic-del]').forEach((b) => {
      b.onclick = () => {
        const rem = map.nodes.splice(Number(b.dataset.icDel), 1)[0];
        if (rem) map.links = map.links.filter(([a, c]) => a !== rem.id && c !== rem.id);
        api.setConstellation(map);
        renderIdeaConstellation(body, api);
      };
    });
  }

  // 17. CODE CONVERTER
  function renderCodeConverter(body, api) {
    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Conversor Estrutural (Luau ↔ JS ↔ Python)</h3>
          <div class="inline-btns">
            <select id="ccFrom"><option value="luau">Luau</option><option value="javascript">JavaScript</option><option value="python">Python</option></select>
            <span>→</span>
            <select id="ccTo"><option value="javascript">JavaScript</option><option value="luau">Luau</option><option value="python">Python</option></select>
            <button class="primary-btn" id="ccConvert" type="button">Converter Localmente</button>
            <button class="secondary-btn" id="ccAiConvert" type="button">Refinar com CODER</button>
          </div>
        </div>
        <div class="split-2">
          <textarea id="ccSrc" rows="10" class="mono-area">local function calcularDano(base, mult)\n  if mult <= 0 then\n    return base\n  end\n  return base * mult\nend\nprint(calcularDano(20, 1.5))</textarea>
          <textarea id="ccOut" rows="10" class="mono-area" readonly placeholder="Resultado convertido…"></textarea>
        </div>
        <div id="ccWarnings"></div>
      </section>
    `;

    body.querySelector('#ccConvert').onclick = () => {
      const res = root.OrionCore.convertCodeLocal(
        body.querySelector('#ccSrc').value,
        body.querySelector('#ccFrom').value,
        body.querySelector('#ccTo').value
      );
      body.querySelector('#ccOut').value = res.converted;
      body.querySelector('#ccWarnings').innerHTML = res.warnings.map((w) => `<div class="warn-box">▲ ${esc(w)}</div>`).join('');
    };
    body.querySelector('#ccAiConvert').onclick = () => {
      const from = body.querySelector('#ccFrom').value;
      const to = body.querySelector('#ccTo').value;
      api.sendPromptToChat(`Converta o código abaixo de ${from} para ${to}, preservando a lógica e explicando o que não possui equivalência direta:\n\n\`\`\`${from}\n${body.querySelector('#ccSrc').value.slice(0, 5000)}\n\`\`\``, 'coder');
    };
  }

  // 18. CUSTOM DECK
  function renderCustomDeck(body, api) {
    const state = api.getState();
    const ALL_WIDGETS = [
      { id: 'w-health', label: 'Saúde do Sistema' },
      { id: 'w-missions', label: 'Missões Ativas' },
      { id: 'w-pulse', label: 'Project Pulse' },
      { id: 'w-signals', label: 'Últimos Sinais' },
      { id: 'w-recap', label: 'Session Recap' },
      { id: 'w-cards', label: 'Knowledge Cards' },
    ];
    const deck = state.customDeck || ['w-health', 'w-missions', 'w-pulse', 'w-recap'];

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Custom Deck — Widgets da Central</h3>
          <button class="secondary-btn" id="cdReset" type="button">Restaurar Padrão</button>
        </div>
        <div class="check-stack">
          ${ALL_WIDGETS.map((w) => `
            <label><input type="checkbox" data-cd-w="${w.id}" ${deck.includes(w.id) ? 'checked' : ''}> ${esc(w.label)}</label>
          `).join('')}
        </div>
        <div class="holo-grid-2" style="margin-top:14px">
          ${deck.map((wid) => {
            if (wid === 'w-health') return `<div class="holo-card"><span class="card-kicker">Saúde</span><strong>${state.health?.configured ? 'IA Online' : 'IA Pendente'}</strong><span class="card-meta">${state.errorLogs.length} erro(s)</span></div>`;
            if (wid === 'w-missions') return `<div class="holo-card"><span class="card-kicker">Missões</span><strong>${state.missions.length} registrada(s)</strong><span class="card-meta">${state.missions.filter((m) => m.status === 'concluida').length} concluída(s)</span></div>`;
            if (wid === 'w-pulse') return `<div class="holo-card"><span class="card-kicker">Projetos</span><strong>${state.projects.length} projeto(s)</strong><span class="card-meta">${state.milestones.length} marcos</span></div>`;
            if (wid === 'w-signals') return `<div class="holo-card"><span class="card-kicker">Sinais</span><strong>${state.signals.filter((s) => !s.read).length} não lido(s)</strong><span class="card-meta">${state.signals.length} total</span></div>`;
            if (wid === 'w-recap') return `<div class="holo-card"><span class="card-kicker">Session Recap</span><strong>${state.activityLogs.length} ações</strong><span class="card-meta">Nesta sessão</span></div>`;
            return `<div class="holo-card"><span class="card-kicker">Knowledge Cards</span><strong>${state.cards.length} cartões</strong></div>`;
          }).join('')}
        </div>
      </section>
    `;

    body.querySelectorAll('[data-cd-w]').forEach((cb) => {
      cb.onchange = () => {
        const next = [...body.querySelectorAll('[data-cd-w]:checked')].map((el) => el.dataset.cdW);
        api.setCustomDeck(next);
        renderCustomDeck(body, api);
      };
    });
    body.querySelector('#cdReset').onclick = () => {
      api.setCustomDeck(['w-health', 'w-missions', 'w-pulse', 'w-recap']);
      renderCustomDeck(body, api);
    };
  }

  // LAB: PROJECT SCANNER & DIGITAL TWIN
  function renderProjectScanner(body, api) {
    const state = api.getState();
    const scan = state.lastProjectScan;
    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Project Scanner (Análise Segura Local)</h3>
          <p class="panel-note">Selecione arquivos (.lua, .luau, .js, .ts, .json, .md) ou cole código. Nenhum arquivo é executado automaticamente.</p>
          <label class="secondary-btn file-btn">Selecionar Arquivos do Projeto<input id="psFiles" type="file" multiple accept=".lua,.luau,.js,.ts,.json,.md,.txt,.css,.html" hidden></label>
          <label>Ou cole um script rápido
            <textarea id="psPaste" rows="6" class="mono-area" placeholder="-- Cole um script Luau ou JS para inspecionar…"></textarea>
          </label>
          <button class="primary-btn" id="psRunPaste" type="button">Analisar Script Colado</button>
        </section>

        <section class="holo-panel">
          <h3>Digital Twin Estrutural</h3>
          ${!scan ? '<p class="empty-msg">Aguardando arquivos para construir o mapa estrutural.</p>' : `
            <div class="holo-grid-2">
              <div class="holo-card"><span class="card-kicker">Arquivos</span><strong class="card-metric">${scan.fileCount}</strong></div>
              <div class="holo-card"><span class="card-kicker">Dependências</span><strong class="card-metric">${scan.dependencies.length}</strong></div>
            </div>
            <p class="panel-note">Serviços/Módulos: ${esc(scan.dependencies.join(', ') || 'Nenhum detectado')}</p>
            ${scan.risks.map((r) => `<div class="warn-box">▲ ${esc(r)}</div>`).join('')}
            <div class="list-stack">
              ${scan.nodes.map((n) => `<div class="check-row"><span>${esc(n.name)} (${n.lines} linhas)</span><small class="tone-muted">${esc(n.imports.join(', ') || 'sem imports')}</small></div>`).join('')}
            </div>
          `}
        </section>
      </div>
    `;

    body.querySelector('#psFiles').onchange = async (e) => {
      const files = [...(e.target.files || [])].slice(0, 20);
      const loaded = [];
      for (const f of files) {
        if (f.size <= 300_000) loaded.push({ name: f.name, content: await f.text() });
      }
      api.setLastProjectScan(root.OrionCore.scanProjectFiles(loaded));
      renderProjectScanner(body, api);
    };
    body.querySelector('#psRunPaste').onclick = () => {
      const txt = body.querySelector('#psPaste').value;
      if (!txt.trim()) return;
      api.setLastProjectScan(root.OrionCore.scanProjectFiles([{ name: 'ScriptColado.luau', content: txt }]));
      renderProjectScanner(body, api);
    };
  }

  // LAB: VFX LAB
  function renderVfxLab(body, api) {
    body.innerHTML = `
      <section class="holo-panel">
        <h3>VFX Lab — Planejador Roblox Studio</h3>
        <div class="form-grid">
          <label>Tipo de Efeito
            <select id="vfxType"><option>Impacto / Explosão</option><option>Aura / Energia</option><option>Slash / Espada</option><option>Trail de Velocidade</option></select>
          </label>
          <label>Cor Principal <input id="vfxColor" type="color" value="#2ac8ff"></label>
          <label>Taxa (Rate) <input id="vfxRate" type="number" value="40" min="1" max="500"></label>
          <label>Lifetime (s) <input id="vfxLife" type="number" step="0.1" value="0.6"></label>
        </div>
        <div class="inline-btns">
          <button class="primary-btn" id="vfxGenLocal" type="button">Gerar Estrutura Luau Local</button>
          <button class="secondary-btn" id="vfxAskAi" type="button">Expandir com ROBLOX EXPERT</button>
        </div>
        <pre id="vfxOut" class="mini-pre" style="margin-top:12px"></pre>
      </section>
    `;

    body.querySelector('#vfxGenLocal').onclick = () => {
      const type = body.querySelector('#vfxType').value;
      const rate = Number(body.querySelector('#vfxRate').value || 40);
      const life = Number(body.querySelector('#vfxLife').value || 0.6);
      const hex = body.querySelector('#vfxColor').value;
      body.querySelector('#vfxOut').textContent = `-- Local: ReplicatedStorage/VFX/${type.replace(/\W+/g, '')}\nlocal attachment = Instance.new("Attachment")\nlocal emitter = Instance.new("ParticleEmitter")\nemitter.Rate = ${rate}\nemitter.Lifetime = NumberRange.new(${life})\nemitter.LightEmission = 0.85\nemitter.Color = ColorSequence.new(Color3.fromHex("${hex}"))\nemitter.Parent = attachment\n-- Otimização: limite partículas ativas em dispositivos móveis com Emit() em vez de Rate alto contínuo.`;
    };
    body.querySelector('#vfxAskAi').onclick = () => {
      api.sendPromptToChat(`Planeje um VFX "${body.querySelector('#vfxType').value}" no Roblox Studio com cor ${body.querySelector('#vfxColor').value}, Rate ${body.querySelector('#vfxRate').value}, Lifetime ${body.querySelector('#vfxLife').value}s, incluindo hierarquia no Explorer, Attachments, Beams/Trails e otimização mobile.`, 'roblox-expert');
    };
  }

  // LAB: ANIMATION INTELLIGENCE
  function renderAnimationLab(body, api) {
    body.innerHTML = `
      <section class="holo-panel">
        <h3>Animation Intelligence — R6 / R15</h3>
        <div class="form-grid">
          <label>Rig <select id="anRig"><option>R15</option><option>R6</option></select></label>
          <label>Ação <input id="anAction" value="Ataque Pesado com Dash"></label>
          <label>Duração Total (s) <input id="anDur" type="number" step="0.05" value="0.85"></label>
        </div>
        <div class="inline-btns">
          <button class="primary-btn" id="anPlanLocal" type="button">Gerar Poses & Timing</button>
          <button class="secondary-btn" id="anAskAi" type="button">Gerar Script com ROBLOX EXPERT</button>
        </div>
        <pre id="anOut" class="mini-pre" style="margin-top:12px"></pre>
      </section>
    `;
    body.querySelector('#anPlanLocal').onclick = () => {
      const rig = body.querySelector('#anRig').value;
      const d = Number(body.querySelector('#anDur').value || 0.85);
      body.querySelector('#anOut').textContent = `Rig: ${rig} · Ação: ${body.querySelector('#anAction').value}\n0.00s → Antecipação (recuo de torso/braços, 20%)\n${(d * 0.25).toFixed(2)}s → Impulso & Apex (keyframe Marker "HitStart", 35%)\n${(d * 0.65).toFixed(2)}s → Follow-through & desaceleração (25%)\n${d.toFixed(2)}s → Retorno para Idle (Blend 0.15s)`;
    };
    body.querySelector('#anAskAi').onclick = () => {
      api.sendPromptToChat(`Crie um plano completo de animação ${body.querySelector('#anRig').value} para "${body.querySelector('#anAction').value}" (${body.querySelector('#anDur').value}s), incluindo poses, KeyframeReached/GetMarkerReachedSignal e integração segura em LocalScript/Script.`, 'roblox-expert');
    };
  }

  // LAB: GAME DESIGNER, CODE REVIEW, BUG HUNTER & TEST LAB
  function renderGameDesignerLab(body, api) {
    body.innerHTML = `
      <section class="holo-panel">
        <h3>Game Designer · Code Review · Bug Hunter · Test Lab</h3>
        <p class="panel-note">Escolha o laboratório para despachar uma análise estruturada ao agente especialista correspondente.</p>
        <div class="form-grid">
          <label>Modo
            <select id="gdMode">
              <option value="roblox-expert">Game Designer (Mecânicas & Balanceamento)</option>
              <option value="reviewer">Code Review (Segurança & Qualidade)</option>
              <option value="debugger">Bug Hunter (Diagnóstico de Erros)</option>
              <option value="coder">Test Lab (Gerar Testes Unitários)</option>
            </select>
          </label>
        </div>
        <textarea id="gdInput" rows="7" class="mono-area" placeholder="Descreva a mecânica, cole um stack trace de erro ou cole o código para revisão/testes…"></textarea>
        <button class="primary-btn" id="gdSend" type="button">Executar no Agente Especialista</button>
      </section>
    `;
    body.querySelector('#gdSend').onclick = () => {
      const mode = body.querySelector('#gdMode').value;
      const txt = body.querySelector('#gdInput').value.trim();
      if (!txt) return api.toast('Insira os dados para análise.');
      api.sendPromptToChat(txt, mode);
    };
  }

  // LAB: BLENDER 3D PIPELINE (Modelagem, Rigging, Escala, UV/PBR, Exportação FBX/GLB & Script bpy)
  function renderBlenderPipeline(body, api) {
    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Blender 3D Pipeline — Roblox Studio</h3>
            <span class="tone-muted">Checklist & Automação bpy</span>
          </div>
          <p class="panel-note">Pipeline técnico de modelagem, rigging e exportação para o Roblox Studio sem distorção de normais, escala ou perda de keyframes.</p>

          <div class="blender-checklist">
            <label class="check-row-item"><input type="checkbox" id="blCheckScale" checked> <span><b>1. Escala & Unidades:</b> 1 stud = 0.28 metros. Unit Scale configurada para 0.01 ou Apply Scale (Ctrl+A).</span></label>
            <label class="check-row-item"><input type="checkbox" id="blCheckRig" checked> <span><b>2. Rigging R6/R15:</b> HumanoidRootPart na base, bones com rotações zeradas (Roll 0°) e nomes padronizados.</span></label>
            <label class="check-row-item"><input type="checkbox" id="blCheckMesh" checked> <span><b>3. Malha & Geometria:</b> Máx. 10.000 polígonos por MeshPart, Recalculate Normals (Shift+N) e Face Orientation azul.</span></label>
            <label class="check-row-item"><input type="checkbox" id="blCheckUV" checked> <span><b>4. UV & Texturas PBR:</b> Mapa UV 1024x1024, SurfaceAppearance (Color, Roughness, Metalness, NormalMap).</span></label>
            <label class="check-row-item"><input type="checkbox" id="blCheckExport" checked> <span><b>5. Exportação:</b> .fbx (Forward -Z, Up Y, Only Deform Bones) ou .glb sem compressão destrutiva.</span></label>
          </div>

          <div class="form-grid" style="margin-top:14px">
            <label>Tipo de Ativo
              <select id="blAssetType">
                <option value="accessory">Acessório / Chapéu / Arma</option>
                <option value="rig-r15">Rig Personagem R15 (15 MeshParts)</option>
                <option value="prop">Prop / Cenário / Construção</option>
                <option value="vehicle">Veículo / Chassi</option>
              </select>
            </label>
            <label>Formato de Exportação
              <select id="blExportFormat">
                <option value="fbx">FBX (.fbx) — Padrão Roblox Studio</option>
                <option value="glb">glTF / GLB (.glb) — Com PBR embutido</option>
              </select>
            </label>
          </div>

          <div class="panel-actions" style="margin-top:14px">
            <button class="primary-btn" id="blGenScriptBtn" type="button">Gerar Script Python (bpy)</button>
            <button class="secondary-btn" id="blAskRobloxExpert" type="button">Enviar ao ROBLOX EXPERT</button>
            <button class="secondary-btn" id="blAskNexusPrime" type="button">Enviar ao NEXUS PRIME</button>
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Script Python (bpy) para Blender</h3>
            <button class="secondary-btn copy-btn" id="blCopyCode" type="button">Copiar Script</button>
          </div>
          <p class="panel-note">Cole no Blender na aba <b>Scripting</b> e clique em <b>Run Script</b> para configurar o ambiente e gerar a base correta.</p>
          <pre id="blCodeOut" class="mini-pre" style="max-height:360px; overflow-y:auto; font-size:11px"></pre>
        </section>
      </div>
    `;

    function updateScript() {
      const type = body.querySelector('#blAssetType').value;
      const fmt = body.querySelector('#blExportFormat').value;
      const py = `# ====================================================\n# NEXUS-ORION · BLENDER 3D PIPELINE TO ROBLOX STUDIO\n# Modo: ${type.toUpperCase()} | Formato: ${fmt.toUpperCase()}\n# ====================================================\nimport bpy\nimport math\n\n# 1. Configurar Unidades do Mundo para Escala Roblox (1 stud = ~0.28m)\nscene = bpy.context.scene\nscene.unit_settings.system = 'METRIC'\nscene.unit_settings.scale_length = 0.01  # Alinha 1 blender unit com precisao de studs\nscene.unit_settings.length_unit = 'METERS'\n\n# 2. Preparar objetos e colecoes\nprint("[NEXUS] Configurando pipeline Roblox para ${type}...")\n\n# 3. Aplicar todas as transformacoes (Loc/Rot/Scale)\nfor obj in bpy.context.selected_objects:\n    bpy.context.view_layer.objects.active = obj\n    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)\n    if obj.type == 'MESH':\n        bpy.ops.object.mode_set(mode='EDIT')\n        bpy.ops.mesh.select_all(action='SELECT')\n        bpy.ops.mesh.normals_make_consistent(inside=False)\n        bpy.ops.object.mode_set(mode='OBJECT')\n\n# 4. Status de Exportacao\nprint("[NEXUS] Ativo pronto para exportar em .${fmt} com Z-forward e Y-up para Roblox Studio!")\n`;
      body.querySelector('#blCodeOut').textContent = py;
    }

    updateScript();
    body.querySelector('#blAssetType').onchange = updateScript;
    body.querySelector('#blExportFormat').onchange = updateScript;

    body.querySelector('#blGenScriptBtn').onclick = () => {
      updateScript();
      api.toast('Script bpy atualizado.');
    };
    body.querySelector('#blCopyCode').onclick = () => {
      const txt = body.querySelector('#blCodeOut').textContent;
      navigator.clipboard?.writeText(txt).then(() => api.toast('Script copiado!')).catch(() => {});
    };
    body.querySelector('#blAskRobloxExpert').onclick = () => {
      const type = body.querySelector('#blAssetType').value;
      api.sendPromptToChat(`Preciso de um pipeline de modelagem e rigging no Blender 3D para um "${type}" destinado ao Roblox Studio. Detalhe hierarquia de bones, nomes, escala e como importar no Asset Manager.`, 'roblox-expert');
    };
    body.querySelector('#blAskNexusPrime').onclick = () => {
      const type = body.querySelector('#blAssetType').value;
      api.sendPromptToChat(`NEXUS PRIME: Crie um script avançado em Blender Python (bpy) para gerar proceduralmente um modelo 3D de "${type}" com bmesh, materiais emissivos e otimização de polígonos para Roblox Studio.`, 'nexus-prime');
    };
  }

  root.NexusSkills = {
    CATALOG: SKILL_CATALOG,
    mount: mountSkillsHub,
    stopAudioReactor,
  };
}(typeof self !== 'undefined' ? self : this));
