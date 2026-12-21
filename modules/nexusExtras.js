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

  function buildDotPrecisionSvg(state) {
    const missions = Array.isArray(state.missions) ? state.missions : [];
    const totalSteps = missions.reduce((acc, m) => acc + (m.steps?.length || 0), 0);
    const doneSteps = missions.reduce((acc, m) => acc + (m.steps?.filter((s) => s.done).length || 0), 0);
    const checks = Number(state.checksRun || 0);
    const errors = Array.isArray(state.errorLogs) ? state.errorLogs.length : 0;

    let ratio = null;
    if (totalSteps > 0 || checks > 0) {
      const okCount = doneSteps + checks;
      const totalCount = totalSteps + checks + errors;
      ratio = totalCount > 0 ? Math.max(0, Math.min(1, okCount / totalCount)) : null;
    }

    const cx = 110;
    const cy = 110;
    const dots = [];
    const rings = [36, 52, 68, 84];
    let idx = 0;
    const totalDots = rings.reduce((a, r, ri) => a + (12 + ri * 6), 0);
    const activeCutoff = ratio === null ? 0 : Math.round(ratio * totalDots);

    rings.forEach((r, ri) => {
      const count = 12 + ri * 6;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        const active = ratio !== null && idx < activeCutoff;
        const fill = active ? '#2ac8ff' : 'rgba(130, 228, 255, 0.16)';
        dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.7" fill="${fill}" />`);
        idx++;
      }
    });

    const pctLabel = ratio === null ? '—' : `${Math.round(ratio * 100)}%`;
    return `
      <div class="dot-precision-wrap">
        <svg viewBox="0 0 220 220" class="dot-precision-svg" role="img" aria-label="Medidor matricial de precisão real">
          <circle cx="${cx}" cy="${cy}" r="24" fill="rgba(42,200,255,0.12)" stroke="rgba(42,200,255,0.55)" stroke-width="1.4" />
          ${dots.join('')}
          <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#e8f5ff" font-size="16" font-weight="700" font-family="monospace">${esc(pctLabel)}</text>
        </svg>
        <div class="dot-precision-legend">
          <span>Passos/Checks: <b>${doneSteps + checks}</b></span>
          <span>Pendentes: <b>${Math.max(0, totalSteps - doneSteps)}</b></span>
          <span>Erros: <b>${errors}</b></span>
        </div>
      </div>
    `;
  }

  function collectBrainItems(state, filter = 'all') {
    const items = [];
    if (filter === 'all' || filter === 'memory') {
      (state.memory || []).slice(0, 8).forEach((m, i) => items.push({
        id: `mem-${i}`,
        kind: 'memory',
        label: m.category || 'Memória',
        text: m.text,
        color: '#2ac8ff',
        nav: 'memory',
      }));
    }
    if (filter === 'all' || filter === 'projects') {
      (state.projects || []).slice(0, 6).forEach((p, i) => items.push({
        id: `proj-${i}`,
        kind: 'projects',
        label: 'Projeto',
        text: `${p.name}${p.stack ? ` · ${p.stack}` : ''}`,
        color: '#38bdf8',
        nav: 'projects',
      }));
    }
    if (filter === 'all' || filter === 'missions') {
      (state.missions || []).slice(0, 6).forEach((m, i) => items.push({
        id: `miss-${i}`,
        kind: 'missions',
        label: 'Missão',
        text: `${m.title} (${m.status || 'ativa'})`,
        color: '#34d399',
        nav: 'missions',
      }));
    }
    if (filter === 'all' || filter === 'cards') {
      (state.cards || []).slice(0, 6).forEach((c, i) => items.push({
        id: `card-${i}`,
        kind: 'cards',
        label: 'Card',
        text: c.title,
        color: '#a78bfa',
        nav: 'skills',
      }));
    }
    if (filter === 'all' || filter === 'references') {
      (state.references || []).slice(0, 6).forEach((r, i) => items.push({
        id: `ref-${i}`,
        kind: 'references',
        label: 'Ref',
        text: r.title,
        color: '#fbbf24',
        nav: 'references',
      }));
    }
    return items;
  }

  function buildSecondBrainSvg(items) {
    const cx = 240;
    const cy = 155;
    if (items.length === 0) {
      return `
        <svg viewBox="0 0 480 310" class="neural-svg" role="img" aria-label="Constelação Second Brain vazia">
          <circle cx="${cx}" cy="${cy}" r="36" fill="rgba(42,200,255,0.12)" stroke="#2ac8ff" stroke-width="2" />
          <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#e8f5ff" font-size="11" font-family="monospace">SECOND BRAIN</text>
          <text x="${cx}" y="${cy + 58}" text-anchor="middle" fill="#8eaac0" font-size="11">Adicione Memórias, Projetos, Missões ou Referências para mapear sua constelação real.</text>
        </svg>
      `;
    }

    const linesAndDots = items.map((it, i) => {
      const ring = i % 2 === 0 ? 84 : 122;
      const ang = (i / items.length) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(ang) * ring;
      const y = cy + Math.sin(ang) * ring;
      const shortLbl = String(it.text || it.label || '').slice(0, 14);
      return `
        <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(130,228,255,0.26)" stroke-width="1" />
        <g class="neural-node" data-brain-idx="${i}" data-brain-nav="${esc(it.nav)}" style="cursor:pointer">
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="${esc(it.color)}" opacity="0.16" />
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="${esc(it.color)}" opacity="0.95" />
          <text x="${x.toFixed(1)}" y="${(y + 18).toFixed(1)}" text-anchor="middle" fill="#b7d2e8" font-size="8" font-family="monospace">${esc(shortLbl)}</text>
          <title>${esc(it.label)}: ${esc(String(it.text || '').slice(0, 80))}</title>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 480 310" class="neural-svg" role="img" aria-label="Constelação Second Brain NEXUS-ORION">
        <circle cx="${cx}" cy="${cy}" r="84" fill="none" stroke="rgba(42,200,255,0.14)" stroke-dasharray="3 4" />
        <circle cx="${cx}" cy="${cy}" r="122" fill="none" stroke="rgba(42,200,255,0.09)" stroke-dasharray="3 4" />
        ${linesAndDots}
        <circle cx="${cx}" cy="${cy}" r="30" fill="#082442" stroke="#82e4ff" stroke-width="2" />
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700" font-family="monospace">NEXUS (${items.length})</text>
      </svg>
    `;
  }

  let activeBrainFilter = 'all';

  function mountNeuralCore(container, api) {
    if (!container) return;
    const state = api.getState();
    const agents = Object.values((root.OrionCore && root.OrionCore.AGENTS) || {});
    const health = state.health || {};
    const providers = health.providers || {};

    const specialists = agents.filter((a) => !['orion-core', 'nexus-prime'].includes(a.id));
    const swarmNodes = specialists.map((ag, idx) => {
      const y = 36 + idx * 42;
      return `
        <path class="swarm-flow-line" d="M 190 165 C 245 165, 250 ${y}, 305 ${y}" fill="none" stroke="rgba(42,200,255,0.45)" stroke-width="1.35" />
        <path class="swarm-flow-line" d="M 415 ${y} C 435 ${y}, 440 165, 455 165" fill="none" stroke="rgba(52,211,153,0.36)" stroke-width="1.2" />
        <g class="neural-node" data-pick-neural-agent="${esc(ag.id)}" style="cursor:pointer">
          <rect x="305" y="${y - 14}" width="110" height="28" rx="7" fill="#071930" stroke="${esc(ag.color || '#2ac8ff')}" stroke-width="1.4" />
          <text x="360" y="${y + 4}" text-anchor="middle" fill="#e8f5ff" font-size="9" font-family="monospace">${esc(ag.name.slice(0, 14))}</text>
        </g>
      `;
    }).join('');

    const brainItems = collectBrainItems(state, activeBrainFilter);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">NEXUS CORE · SWARM GRAPH, MATRIZ &amp; SECOND BRAIN</p>
          <h1>Rede Neural &amp; Precisão Real</h1>
          <p class="module-sub">Orquestração real dos ${agents.length} agentes ORION CORE, medidor matricial de execução e constelação de conhecimento armazenado.</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" data-nav="central" type="button">Voltar à Central</button>
        </div>
      </div>

      <div class="split-2" style="margin-bottom:14px">
        <section class="holo-panel">
          <h3>Grafo de Orquestração Multiagente</h3>
          <p class="panel-note">Fluxo real: Missão → Memória/Contexto → ORION CORE → Especialista → Verificação. Clique em qualquer agente.</p>
          <svg viewBox="0 0 540 330" class="neural-svg" role="img" aria-label="Grafo de orquestração multiagente NEXUS-ORION">
            <line class="swarm-flow-line" x1="92" y1="165" x2="122" y2="165" stroke="rgba(42,200,255,0.65)" stroke-width="1.8" />
            <g class="neural-node" data-pick-neural-agent="nexus-prime" style="cursor:pointer">
              <rect x="14" y="143" width="78" height="44" rx="9" fill="#071930" stroke="#38bdf8" stroke-width="1.6" />
              <text x="53" y="162" text-anchor="middle" fill="#e8f5ff" font-size="9" font-weight="700" font-family="monospace">MISSÃO</text>
              <text x="53" y="176" text-anchor="middle" fill="#8eaac0" font-size="8" font-family="monospace">Input/OLHO</text>
            </g>
            <g class="neural-node" data-pick-neural-agent="orion-core" style="cursor:pointer">
              <rect x="122" y="137" width="68" height="56" rx="11" fill="#0d3559" stroke="#82e4ff" stroke-width="2" />
              <text x="156" y="162" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700" font-family="monospace">ORION</text>
              <text x="156" y="175" text-anchor="middle" fill="#82e4ff" font-size="8" font-family="monospace">CORE</text>
            </g>
            ${swarmNodes}
            <g>
              <rect x="455" y="143" width="72" height="44" rx="9" fill="#09292b" stroke="#34d399" stroke-width="1.5" />
              <text x="491" y="163" text-anchor="middle" fill="#e8f5ff" font-size="9" font-weight="700" font-family="monospace">VERIFY</text>
              <text x="491" y="176" text-anchor="middle" fill="#34d399" font-size="8" font-family="monospace">Output</text>
            </g>
          </svg>
        </section>

        <section class="holo-panel">
          <h3>Precisão Matricial Real &amp; Provedores</h3>
          <div class="neural-precision-grid">
            ${buildDotPrecisionSvg(state)}
            <div class="check-list compact" style="flex:1;min-width:210px">
              <div class="check-row"><span>Infinall IA (<code>app.infinall.ai</code>)</span><strong class="${providers.infinall ? 'tone-ok' : 'tone-cyan'}">${providers.infinall ? 'Ponte Ativa' : 'Site Integrado'}</strong></div>
              <div class="check-row"><span>Cofre Multi-IA / Provedor Ativo</span><strong class="${providers.openai ? 'tone-ok' : 'tone-muted'}">${providers.openai ? esc((providers.active || 'OpenAI').toUpperCase()) : 'Motor Neural Free'}</strong></div>
              <div class="check-row"><span>Web Grounding</span><strong class="${health.webSearchAvailable ? 'tone-ok' : 'tone-muted'}">${health.webSearchAvailable ? 'Disponível' : 'Indisponível'}</strong></div>
              <div class="check-row"><span>Última Latência IA</span><strong class="tabular-nums">${state.lastApiLatencyMs ? `${state.lastApiLatencyMs} ms` : 'Aguardando chat'}</strong></div>
              <div class="check-row"><span>Latência HTTP Ping</span><strong class="tabular-nums">${state.serverPingMs ? `${state.serverPingMs} ms` : '—'}</strong></div>
            </div>
          </div>
        </section>
      </div>

      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Second Brain · Constelação de Conhecimento Real</h3>
          <span class="tone-muted" style="font-size:12px">Ciano: Memória · Azul: Projetos · Verde: Missões · Violeta: Cards · Âmbar: Referências</span>
        </div>
        <div class="brain-toolbar" role="tablist" aria-label="Filtros Second Brain">
          ${[
            ['all', 'Todos'],
            ['memory', 'Memórias'],
            ['projects', 'Projetos'],
            ['missions', 'Missões'],
            ['cards', 'Cards'],
            ['references', 'Referências'],
          ].map(([k, lbl]) => `<button class="seg-tab ${activeBrainFilter === k ? 'active' : ''}" data-brain-filter="${k}" type="button">${lbl}</button>`).join('')}
        </div>
        <div id="secondBrainStage">${buildSecondBrainSvg(brainItems)}</div>
        <div class="brain-inspector" id="secondBrainInspector">
          <span class="tone-muted">Passe o mouse ou clique em um nó da constelação para inspecionar e abrir seu módulo.</span>
        </div>
      </section>
    `;

    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');
    container.querySelectorAll('[data-pick-neural-agent]').forEach((el) => {
      el.onclick = () => {
        const agId = el.dataset.pickNeuralAgent;
        api.navigate('chat');
        const sel = document.getElementById('agentSelect');
        if (sel && agId) sel.value = agId;
      };
    });

    container.querySelectorAll('[data-brain-filter]').forEach((btn) => {
      btn.onclick = () => {
        activeBrainFilter = btn.dataset.brainFilter;
        mountNeuralCore(container, api);
      };
    });

    const inspector = container.querySelector('#secondBrainInspector');
    const showNodeInspector = (idx) => {
      const item = brainItems[idx];
      if (!item || !inspector) return;
      inspector.innerHTML = `
        <div>
          <span class="badge-chip" style="border-color:${esc(item.color)}">${esc(item.label)}</span>
          <strong style="margin-left:8px">${esc(item.text)}</strong>
        </div>
        <button class="secondary-btn btn-xs" id="brainOpenModuleBtn" type="button">Abrir Módulo →</button>
      `;
      inspector.querySelector('#brainOpenModuleBtn').onclick = () => api.navigate(item.nav);
    };

    container.querySelectorAll('[data-brain-idx]').forEach((el) => {
      const idx = Number(el.dataset.brainIdx);
      el.onmouseenter = () => showNodeInspector(idx);
      el.onclick = () => {
        showNodeInspector(idx);
        api.navigate(el.dataset.brainNav);
      };
    });
  }

  function mountReferenceLibrary(container, api) {
    if (!container) return;
    const state = api.getState();
    const refs = Array.isArray(state.references) ? state.references : [];

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">NEXUS REFERENCE LIBRARY · ARQUIVO VISUAL LOCAL</p>
          <h1>Biblioteca de Referências</h1>
          <p class="module-sub">Organize imagens e vídeos locais importados por você como referências de design, Roblox, Blender 3D ou arquitetura.</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" data-nav="central" type="button">Voltar à Central</button>
        </div>
      </div>

      <div class="split-2">
        <section class="holo-panel">
          <h3>Importar Referência Local</h3>
          <label>Título da Referência <input id="refTitleInput" placeholder="Ex.: Referência HUD Sci-Fi / Malha Blender"></label>
          <label>Etiqueta / Categoria <input id="refTagInput" placeholder="Ex.: UI, VFX, Blender, Mapa"></label>
          <label>Arquivo (Imagem PNG/JPG/WebP ou Vídeo curto MP4/WebM)
            <input id="refFileInput" type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm">
          </label>
          <p class="panel-note">Os arquivos ficam armazenados localmente no navegador (imagens redimensionadas para leveza; vídeos referenciados na sessão).</p>
          <button class="primary-btn" id="refAddBtn" type="button">Adicionar à Biblioteca</button>
        </section>

        <section class="holo-panel">
          <h3>Acervo de Referências (<span id="refCountLabel">${refs.length}</span>)</h3>
          <div id="refGrid" class="ref-grid">
            ${refs.length === 0 ? '<p class="empty-msg">Nenhuma referência importada ainda.</p>' : refs.map((r) => `
              <article class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(r.title)}</strong>
                  <span class="badge-chip">${esc(r.tag || 'Geral')}</span>
                </div>
                ${r.kind === 'video'
                  ? `<video src="${esc(r.src)}" controls class="screen-video" style="max-height:150px"></video>`
                  : `<img src="${esc(r.src)}" alt="${esc(r.title)}" style="width:100%;max-height:160px;object-fit:cover;border-radius:8px">`}
                <div class="inline-btns" style="margin-top:8px">
                  ${r.kind !== 'video' ? `<button class="secondary-btn" data-ref-olho="${esc(r.id)}" type="button">Analisar no OLHO</button>` : ''}
                  <button class="danger-btn" data-ref-del="${esc(r.id)}" type="button">Remover</button>
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');

    container.querySelector('#refAddBtn').onclick = () => {
      const file = container.querySelector('#refFileInput').files?.[0];
      const title = container.querySelector('#refTitleInput').value.trim() || file?.name || 'Referência';
      const tag = container.querySelector('#refTagInput').value.trim() || 'Geral';
      if (!file) return api.toast('Selecione uma imagem ou vídeo local primeiro.');

      if (file.type.startsWith('video/')) {
        const url = URL.createObjectURL(file);
        api.addReferenceItem({ id: `ref-${Date.now()}`, title, tag, kind: 'video', src: url, sessionOnly: true });
        mountReferenceLibrary(container, api);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        api.addReferenceItem({ id: `ref-${Date.now()}`, title, tag, kind: 'image', src: reader.result });
        mountReferenceLibrary(container, api);
      };
      reader.readAsDataURL(file);
    };

    container.querySelectorAll('[data-ref-del]').forEach((btn) => {
      btn.onclick = () => {
        api.deleteReferenceItem(btn.dataset.refDel);
        mountReferenceLibrary(container, api);
      };
    });

    container.querySelectorAll('[data-ref-olho]').forEach((btn) => {
      btn.onclick = () => {
        const item = (api.getState().references || []).find((x) => x.id === btn.dataset.refOlho);
        if (item && item.src) {
          api.attachDataImageToOlho(item.src);
          api.navigate('olho');
        }
      };
    });
  }

  root.NexusExtras = {
    mountNeuralCore,
    mountReferenceLibrary,
  };
}(typeof self !== 'undefined' ? self : this));
