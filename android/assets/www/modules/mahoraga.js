(function (root) {
  let samples = [];
  let userLocation = null;
  let activeLayerId = 'modis-terra';
  let activeRegionId = 'rj';

  const GIBS_LAYERS = [
    {
      id: 'modis-terra',
      label: 'MODIS Terra TrueColor',
      layer: 'MODIS_Terra_CorrectedReflectance_TrueColor',
      matrix: '250m',
      ext: 'jpg',
      tilePath: '2/1/2',
      delayNote: 'Atraso operacional típico de 1 a 2 dias.',
    },
    {
      id: 'modis-aqua',
      label: 'MODIS Aqua TrueColor',
      layer: 'MODIS_Aqua_CorrectedReflectance_TrueColor',
      matrix: '250m',
      ext: 'jpg',
      tilePath: '2/1/2',
      delayNote: 'Passagem vespertina NASA EOSDIS Aqua (~250m/px).',
    },
    {
      id: 'black-marble',
      label: 'VIIRS Black Marble (Noturno)',
      layer: 'VIIRS_Black_Marble',
      matrix: '500m',
      ext: 'png',
      tilePath: '2/1/2',
      dateOverride: '2016-01-01',
      delayNote: 'Composição global de luzes noturnas NASA EOSDIS.',
    },
  ];

  const EXPLORER_REGIONS = [
    { id: 'rj', name: 'Rio de Janeiro, RJ', lat: -22.9068, lng: -43.1729 },
    { id: 'sp', name: 'São Paulo, SP', lat: -23.5505, lng: -46.6333 },
    { id: 'amz', name: 'Amazônia (Manaus)', lat: -3.1190, lng: -60.0217 },
    { id: 'ksc', name: 'Cabo Canaveral, EUA', lat: 28.5729, lng: -80.6490 },
    { id: 'tok', name: 'Tóquio, Japão', lat: 35.6762, lng: 139.6503 },
  ];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]);
  }

  function getRecentGibsDate() {
    return 'default';
  }

  function buildGibsUrl(layerDef, gibsDate) {
    const dt = layerDef.dateOverride || gibsDate || 'default';
    return `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${layerDef.layer}/default/${dt}/${layerDef.matrix}/${layerDef.tilePath}.${layerDef.ext}`;
  }

  function formatGibsLabel(dt) {
    return dt === 'default' ? 'Mais recente (NASA)' : dt;
  }

  async function runSinglePing() {
    const t0 = performance.now();
    try {
      const r = await fetch('/api/ping', { cache: 'no-store' });
      const ms = Math.max(1, Math.round(performance.now() - t0));
      if (!r.ok) return { ok: false, ms, at: Date.now() };
      const json = await r.json().catch(() => ({}));
      return { ok: true, ms, serverTime: json.iso, uptimeSeconds: json.uptimeSeconds, at: Date.now() };
    } catch {
      return { ok: false, ms: 0, at: Date.now() };
    }
  }

  async function mountLiveEarth(container, api) {
    if (!container) return;
    const stats = root.NexusTelemetry ? root.NexusTelemetry.computeLatencyStats(samples) : { count: 0 };
    const gibsDate = getRecentGibsDate();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Desconhecido';
    const curLayer = GIBS_LAYERS.find((l) => l.id === activeLayerId) || GIBS_LAYERS[0];
    const gibsTileUrl = buildGibsUrl(curLayer, gibsDate);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">TERRA AO VIVO · TELEMETRIA DE REDE MAHORAGA &amp; PLANET EXPLORER</p>
          <h1>Terra ao Vivo &amp; MAHORAGA</h1>
          <p class="module-sub">Medição real de latência/jitter, localização autorizada, camadas orbitais NASA GIBS e telemetria regional ao vivo via Open-Meteo.</p>
        </div>
        <div class="module-actions">
          <button class="primary-btn" id="mahoragaBurstBtn" type="button">⚡ Medir 5 Pings Reais</button>
          <button class="secondary-btn" id="mahoragaLocateBtn" type="button">📍 Autorizar Localização</button>
          <button class="secondary-btn" data-nav="central" type="button">Voltar à Central</button>
        </div>
      </div>

      <div class="holo-panel mhg-space-hud" style="margin-bottom:14px">
        <div class="mhg-hud-copy">
          <span class="badge-chip">TELEMETRIA ORBITAL · SEM DADOS SIMULADOS</span>
          <p class="panel-note" style="margin:6px 0 0">Rastreio real de ida-e-volta HTTP (<code>/api/ping</code>), clima atmosférico real Open-Meteo e mosaicos públicos NASA EOSDIS GIBS.</p>
        </div>
        <div class="mhg-hud-arc-svg" aria-hidden="true">
          <svg viewBox="0 0 220 72" width="220" height="72">
            <path d="M 10 62 Q 110 -8 210 62" fill="none" stroke="rgba(42,200,255,0.28)" stroke-width="1.5" />
            <path d="M 28 62 Q 110 12 192 62" fill="none" stroke="rgba(130,228,255,0.5)" stroke-width="1.2" stroke-dasharray="4 4" />
            <circle cx="28" cy="62" r="3.5" fill="#2ac8ff" />
            <circle cx="110" cy="24" r="4" fill="#ffffff" />
            <circle cx="192" cy="62" r="3.5" fill="#34d399" />
          </svg>
        </div>
      </div>

      <div class="holo-grid-4 tabular-nums">
        <div class="holo-card"><span class="card-kicker">Latência Média Real</span><strong class="card-metric" id="mhgAvg">${stats.avgMs !== null ? `${stats.avgMs} ms` : '—'}</strong><span class="card-meta">RTT Cliente → Servidor Express</span></div>
        <div class="holo-card"><span class="card-kicker">Min / Máx</span><strong class="card-metric" id="mhgMinMax">${stats.minMs !== null ? `${stats.minMs} / ${stats.maxMs} ms` : '—'}</strong><span class="card-meta" id="mhgSamplesCount">Amostras: ${stats.count}</span></div>
        <div class="holo-card"><span class="card-kicker">Jitter Médio</span><strong class="card-metric" id="mhgJitter">${stats.jitterMs !== null ? `${stats.jitterMs} ms` : '—'}</strong><span class="card-meta">Variação entre pacotes</span></div>
        <div class="holo-card"><span class="card-kicker">Perda / Fuso</span><strong class="card-metric" id="mhgLoss">${stats.packetLossPct !== null ? `${stats.packetLossPct}%` : '—'}</strong><span class="card-meta">${esc(tz)}</span></div>
      </div>

      <div class="split-2">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>MAHORAGA — Monitor de Latência Real</h3>
            <span class="tone-muted" id="mhgGeoStatus">${userLocation ? `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}` : 'Localização não autorizada'}</span>
          </div>
          <p class="panel-note">Todos os números abaixo são medições reais HTTP para <code>/api/ping</code> nesta sessão — nenhum valor fixo simulado.</p>
          <div id="mhgBars" class="real-bar-chart"></div>
          <hr style="border-color:var(--line-soft);margin:14px 0">
          <div class="panel-head-row">
            <h4>NEXUS EARTH — Planet Explorer</h4>
            <span class="badge-chip">Open-Meteo + Satélite</span>
          </div>
          <p class="panel-note" style="margin:6px 0 8px">Selecione um ponto para consultar condições atmosféricas reais e abrir a visão satélite no Google Maps:</p>
          <div class="inline-btns" id="explorerRegionBtns">
            ${EXPLORER_REGIONS.map((r) => `
              <button class="secondary-btn ${r.id === activeRegionId ? 'active' : ''}" data-exp-region="${r.id}" type="button">${esc(r.name)}</button>
            `).join('')}
          </div>
          <div id="explorerWeatherCard" class="holo-card" style="margin-top:10px">
            <span class="card-kicker">Telemetria Regional</span>
            <strong class="card-metric" id="expTempVal">—</strong>
            <span class="card-meta" id="expMetaVal">Carregando condições reais…</span>
          </div>
          <div class="panel-actions" style="margin-top:10px">
            <button class="primary-btn" id="openMapsSatelliteBtn" type="button">⌖ Abrir Satélite no Google Maps</button>
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Camadas Satelitais Reais (NASA GIBS)</h3>
            <span class="badge-chip" id="gibsDateBadge">Camada: ${esc(formatGibsLabel(curLayer.dateOverride || gibsDate))}</span>
          </div>
          <div class="seg-tabs" id="gibsLayerTabs" style="margin:8px 0 10px">
            ${GIBS_LAYERS.map((l) => `
              <button class="seg-tab ${l.id === curLayer.id ? 'active' : ''}" data-gibs-layer="${l.id}" type="button">${esc(l.label)}</button>
            `).join('')}
          </div>
          <p class="panel-note" id="gibsLayerNote">Provedor: <strong>NASA EOSDIS GIBS (${esc(curLayer.label)})</strong>. ${esc(curLayer.delayNote)}</p>
          <div class="gibs-preview-box">
            <img id="gibsPreviewImg" src="${gibsTileUrl}" alt="Mosaico orbital NASA GIBS" loading="lazy">
            <div id="gibsStatusMsg" class="panel-note" style="margin-top:8px">Carregando tile orbital público NASA GIBS…</div>
          </div>
        </section>
      </div>
    `;

    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');

    const img = container.querySelector('#gibsPreviewImg');
    const gibsMsg = container.querySelector('#gibsStatusMsg');
    const gibsDateBadge = container.querySelector('#gibsDateBadge');
    const gibsLayerNote = container.querySelector('#gibsLayerNote');

    const bindImgHandlers = (layerObj) => {
      const dt = layerObj.dateOverride || gibsDate;
      const dtLabel = formatGibsLabel(dt);
      img.hidden = false;
      gibsDateBadge.textContent = `Camada: ${dtLabel}`;
      gibsLayerNote.innerHTML = `Provedor: <strong>NASA EOSDIS GIBS (${esc(layerObj.label)})</strong>. ${esc(layerObj.delayNote)}`;
      gibsMsg.textContent = `Carregando tile orbital público NASA GIBS (${dtLabel})…`;
      img.onload = () => {
        gibsMsg.innerHTML = `<span class="tone-ok">Imagem satelital NASA GIBS carregada (${esc(dtLabel)} · ${esc(layerObj.label)}).</span>`;
      };
      img.onerror = () => {
        img.hidden = true;
        gibsMsg.innerHTML = '<span class="tone-warn">Tile NASA GIBS indisponível nesta rede/offline no momento (sem simulação de imagem).</span>';
      };
      img.src = buildGibsUrl(layerObj, gibsDate);
    };
    bindImgHandlers(curLayer);

    container.querySelectorAll('[data-gibs-layer]').forEach((btn) => {
      btn.onclick = () => {
        activeLayerId = btn.dataset.gibsLayer;
        container.querySelectorAll('[data-gibs-layer]').forEach((b) => b.classList.toggle('active', b === btn));
        const nextLayer = GIBS_LAYERS.find((l) => l.id === activeLayerId) || GIBS_LAYERS[0];
        bindImgHandlers(nextLayer);
      };
    });

    const getSelectedRegion = () => {
      if (activeRegionId === 'gps' && userLocation) {
        return { id: 'gps', name: 'Minha Localização (GPS)', lat: userLocation.lat, lng: userLocation.lng };
      }
      return EXPLORER_REGIONS.find((r) => r.id === activeRegionId) || EXPLORER_REGIONS[0];
    };

    const loadRegionWeather = async (region) => {
      const tempEl = container.querySelector('#expTempVal');
      const metaEl = container.querySelector('#expMetaVal');
      if (!tempEl || !metaEl) return;
      tempEl.textContent = 'Consultando…';
      metaEl.textContent = `${region.name} (${region.lat.toFixed(4)}, ${region.lng.toFixed(4)})`;
      try {
        const headers = api.getAuthHeaders ? api.getAuthHeaders() : {};
        const r = await fetch(`/api/weather?lat=${encodeURIComponent(region.lat)}&lon=${encodeURIComponent(region.lng)}&label=${encodeURIComponent(region.name)}`, { headers });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.ok) {
          tempEl.textContent = 'Indisponível';
          metaEl.textContent = d.error || 'Open-Meteo indisponível no momento.';
          return;
        }
        tempEl.textContent = `${d.temperatureC ?? '—'} °C · ${d.conditionLabel || ''}`;
        metaEl.textContent = `${d.locationLabel} · Vento: ${d.windKmh ?? '—'} km/h · Umidade: ${d.humidityPct ?? '—'}% (${d.provider})`;
      } catch (err) {
        tempEl.textContent = 'Erro de rede';
        metaEl.textContent = err.message;
      }
    };

    container.querySelectorAll('[data-exp-region]').forEach((btn) => {
      btn.onclick = () => {
        activeRegionId = btn.dataset.expRegion;
        container.querySelectorAll('[data-exp-region]').forEach((b) => b.classList.toggle('active', b === btn));
        loadRegionWeather(getSelectedRegion());
      };
    });

    container.querySelector('#openMapsSatelliteBtn').onclick = () => {
      const reg = getSelectedRegion();
      if (root.NexusMapsView?.setPendingTarget) {
        root.NexusMapsView.setPendingTarget({
          lat: reg.lat,
          lng: reg.lng,
          label: reg.name,
          mapTypeId: 'hybrid',
        });
      }
      api.navigate('maps');
    };

    loadRegionWeather(getSelectedRegion());

    const renderBars = () => {
      const box = container.querySelector('#mhgBars');
      const st = root.NexusTelemetry.computeLatencyStats(samples);
      container.querySelector('#mhgAvg').textContent = st.avgMs !== null ? `${st.avgMs} ms` : '—';
      container.querySelector('#mhgMinMax').textContent = st.minMs !== null ? `${st.minMs} / ${st.maxMs} ms` : '—';
      const sc = container.querySelector('#mhgSamplesCount');
      if (sc) sc.textContent = `Amostras: ${st.count}`;
      container.querySelector('#mhgJitter').textContent = st.jitterMs !== null ? `${st.jitterMs} ms` : '—';
      container.querySelector('#mhgLoss').textContent = st.packetLossPct !== null ? `${st.packetLossPct}%` : '—';

      if (!samples.length) {
        box.innerHTML = '<p class="empty-msg">Clique em "Medir 5 Pings Reais" para coletar telemetria.</p>';
        return;
      }
      const maxBar = Math.max(20, ...samples.map((s) => s.ms || 0));
      box.innerHTML = samples.slice(0, 8).map((s, idx) => {
        const pct = s.ok ? Math.min(100, Math.max(4, Math.round((s.ms / maxBar) * 100))) : 100;
        return `
          <div class="bar-row">
            <span>Probe #${samples.length - idx}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%;${s.ok ? '' : 'background:var(--err)'}"></div></div>
            <strong class="tabular-nums">${s.ok ? `${s.ms} ms` : 'FALHA'}</strong>
          </div>
        `;
      }).join('');
    };

    renderBars();

    container.querySelector('#mahoragaBurstBtn').onclick = async () => {
      const btn = container.querySelector('#mahoragaBurstBtn');
      btn.disabled = true;
      for (let i = 0; i < 5; i++) {
        const probe = await runSinglePing();
        samples.unshift(probe);
        samples = samples.slice(0, 20);
        renderBars();
        if (probe.ok) api.updateLatencyBadge?.(probe.ms);
      }
      btn.disabled = false;
    };

    container.querySelector('#mahoragaLocateBtn').onclick = () => {
      if (!navigator.geolocation) {
        api.toast('Geolocalização não suportada neste navegador.');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          activeRegionId = 'gps';
          container.querySelector('#mhgGeoStatus').textContent = `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`;
          loadRegionWeather(getSelectedRegion());
          api.toast('Localização autorizada para esta sessão.');
        },
        (err) => {
          api.toast(`Localização não autorizada: ${err.message}`);
        },
        { timeout: 8000 }
      );
    };
  }

  root.NexusMahoraga = {
    mount: mountLiveEarth,
    runSinglePing,
    getStats: () => (root.NexusTelemetry ? root.NexusTelemetry.computeLatencyStats(samples) : null),
  };
}(typeof self !== 'undefined' ? self : this));
