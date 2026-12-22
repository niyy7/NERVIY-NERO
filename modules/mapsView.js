(function (root) {
  const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
  let mapInstance = null;
  let markerInstance = null;
  let infoWindowInstance = null;
  let bootstrapLoaded = false;
  let selectedPlaceSummary = null;
  let pendingTarget = null;

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]);
  }

  function isQuotaError(err) {
    const msg = String(err?.message || err || '');
    return /429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|QuotaExceededError|quota/i.test(msg);
  }

  function notifyQuotaIfMatched(err) {
    if (isQuotaError(err)) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { message: String(err?.message || err) } }));
    }
  }

  function ensureMapsBootstrap(apiKey, region, language) {
    if (bootstrapLoaded && window.google?.maps?.importLibrary) {
      return Promise.resolve();
    }
    bootstrapLoaded = true;
    return new Promise((resolve) => {
      ((g) => {
        let h;
        let a;
        let k;
        const p = 'The Google Maps JavaScript API';
        const c = 'google';
        const l = 'importLibrary';
        const q = '__ib__';
        const m = document;
        const b = window;
        b[c] = b[c] || {};
        const d = b[c].maps || (b[c].maps = {});
        const r = new Set();
        const e = new URLSearchParams();
        const u = () => h || (h = new Promise((res, rej) => {
          a = m.createElement('script');
          e.set('libraries', [...r].join(','));
          for (k in g) {
            if (Object.prototype.hasOwnProperty.call(g, k)) {
              e.set(k.replace(/[A-Z]/g, (t) => `_${t[0].toLowerCase()}`), g[k]);
            }
          }
          e.set('callback', `${c}.maps.${q}`);
          a.src = `https://maps.${c}apis.com/maps/api/js?${e.toString()}`;
          d[q] = res;
          a.onerror = () => {
            h = null;
            rej(new Error(`${p} não pôde ser carregado.`));
          };
          a.nonce = m.querySelector('script[nonce]')?.nonce || '';
          m.head.append(a);
        }));
        if (!d[l]) {
          d[l] = (f, ...n) => r.add(f) && u().then(() => d[l](f, ...n));
        }
      })({
        key: apiKey,
        v: 'weekly',
        region: region || 'BR',
        language: language || 'pt-BR',
      });
      resolve();
    });
  }

  function buildInfoDom(title, subtitle, coordsText) {
    const wrap = document.createElement('div');
    wrap.style.color = '#0b192c';
    wrap.style.fontFamily = 'system-ui, sans-serif';
    wrap.style.maxWidth = '240px';
    wrap.style.padding = '2px 4px';

    const strong = document.createElement('strong');
    strong.textContent = title || 'Local selecionado';
    strong.style.display = 'block';
    strong.style.fontSize = '13px';
    wrap.appendChild(strong);

    if (subtitle) {
      const addr = document.createElement('div');
      addr.textContent = subtitle;
      addr.style.fontSize = '12px';
      addr.style.marginTop = '4px';
      addr.style.color = '#334155';
      wrap.appendChild(addr);
    }

    if (coordsText) {
      const coords = document.createElement('div');
      coords.textContent = coordsText;
      coords.style.fontSize = '11px';
      coords.style.marginTop = '4px';
      coords.style.fontFamily = 'monospace';
      coords.style.color = '#0369a1';
      wrap.appendChild(coords);
    }

    return wrap;
  }

  async function mountMapsView(container, api) {
    if (!container) return;
    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">GOOGLE MAPS PLATFORM · GEOESPACIAL</p>
          <h1>Mapa Interativo &amp; Places</h1>
          <p class="module-sub">Exploração geoespacial real com Maps JavaScript API, AdvancedMarkerElement e busca inteligente PlaceAutocompleteElement.</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" id="gmpMyLocationBtn" type="button">📍 Minha Localização</button>
          <button class="secondary-btn" id="gmpSendToChatBtn" type="button" disabled>Enviar Local ao Chat</button>
          <button class="secondary-btn" data-nav="central" type="button">Voltar à Central</button>
        </div>
      </div>

      <div class="holo-panel" style="margin-bottom:14px">
        <div class="maps-toolbar">
          <div class="maps-autocomplete-slot" id="gmpAutocompleteSlot">
            <span class="tone-muted" style="font-size:12px">Carregando busca de lugares…</span>
          </div>
          <div class="inline-btns">
            <button class="secondary-btn" data-gmp-preset="-22.9068,-43.1729,Rio de Janeiro" type="button">Rio de Janeiro</button>
            <button class="secondary-btn" data-gmp-preset="-23.5505,-46.6333,São Paulo" type="button">São Paulo</button>
            <button class="secondary-btn" data-gmp-preset="-15.7975,-47.8919,Brasília" type="button">Brasília</button>
          </div>
        </div>
        <div id="gmpStatusNote" class="panel-note" style="margin:8px 0 0">Conectando à configuração do servidor…</div>
      </div>

      <div class="holo-panel maps-stage-panel">
        <div id="gmpMapCanvas" data-testid="gmp-map-canvas" class="gmp-map-canvas" aria-label="Mapa interativo do Google Maps"></div>
        <div class="maps-footer-meta">
          <span id="gmpSelectedLabel" class="tabular-nums tone-muted">Nenhum marcador selecionado</span>
          <span class="tone-muted" style="font-size:11px">Provedor: Google Maps Platform (chave protegida via /api/maps)</span>
        </div>
      </div>
    `;

    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');
    const statusEl = container.querySelector('#gmpStatusNote');
    const selectedLabel = container.querySelector('#gmpSelectedLabel');
    const sendBtn = container.querySelector('#gmpSendToChatBtn');
    const acSlot = container.querySelector('#gmpAutocompleteSlot');

    sendBtn.onclick = () => {
      if (!selectedPlaceSummary) return;
      api.sendPromptToChat(
        `Contexto Geográfico selecionado no Google Maps:\n- Local: ${selectedPlaceSummary.name}\n- Endereço: ${selectedPlaceSummary.address || 'N/A'}\n- Coordenadas: ${selectedPlaceSummary.lat.toFixed(5)}, ${selectedPlaceSummary.lng.toFixed(5)}\n\nComo posso usar esses dados ou planejar uma rota/análise?`,
        'researcher'
      );
    };

    try {
      const headers = api.getAuthHeaders ? api.getAuthHeaders() : {};
      const res = await fetch('/api/maps', { headers });
      const cfg = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(cfg.error || `HTTP ${res.status}`);
      }
      if (!cfg.configured || !cfg.apiKey) {
        statusEl.innerHTML = '<span class="tone-warn">Google Maps API Key não configurada no ambiente do servidor. Configure GOOGLE_MAPS_API_KEY para ativar o mapa real.</span>';
        acSlot.innerHTML = '<span class="tone-warn" style="font-size:12px">Busca indisponível sem chave configurada.</span>';
        return;
      }

      const canUseVector = (() => {
        try {
          const probe = document.createElement('canvas');
          const gl = probe.getContext('webgl2');
          if (!gl) return false;
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return !/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
        } catch {
          return false;
        }
      })();

      statusEl.textContent = canUseVector
        ? 'Inicializando Google Maps Platform (Vector Map + Places New)…'
        : 'Inicializando Google Maps Platform (Raster Map + Places New)…';
      await ensureMapsBootstrap(cfg.apiKey, cfg.region, cfg.language);

      const [{ Map, InfoWindow }, { AdvancedMarkerElement }, { PlaceAutocompleteElement }] = await Promise.all([
        google.maps.importLibrary('maps'),
        google.maps.importLibrary('marker'),
        google.maps.importLibrary('places'),
      ]);

      const target = pendingTarget;
      pendingTarget = null;
      const center = target ? { lat: target.lat, lng: target.lng } : (cfg.defaultCenter || { lat: -22.9068, lng: -43.1729 });
      const mapEl = container.querySelector('#gmpMapCanvas');

      mapInstance = new Map(mapEl, {
        center,
        zoom: target ? 11 : 12,
        mapId: 'DEMO_MAP_ID',
        mapTypeId: target?.mapTypeId || 'roadmap',
        renderingType: canUseVector ? 'VECTOR' : 'RASTER',
        gestureHandling: 'greedy',
        internalUsageAttributionIds: [ATTRIBUTION_ID],
      });

      infoWindowInstance = new InfoWindow();
      markerInstance = new AdvancedMarkerElement({
        map: mapInstance,
        position: center,
        title: target?.label || 'Rio de Janeiro',
      });

      const updatePlaceSelection = (name, address, pos) => {
        const lat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
        const lng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
        selectedPlaceSummary = { name, address, lat, lng };
        markerInstance.position = { lat, lng };
        markerInstance.title = name || 'Marcador';
        const coordsStr = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        selectedLabel.textContent = `${name} · ${coordsStr}`;
        sendBtn.disabled = false;
        infoWindowInstance.setContent(buildInfoDom(name, address, coordsStr));
        infoWindowInstance.open({
          map: mapInstance,
          anchor: markerInstance,
          shouldFocus: false,
        });
      };

      updatePlaceSelection(target?.label || 'Rio de Janeiro', target ? 'Origem: NEXUS Earth Planet Explorer' : 'Centro padrão de referência', center);

      // Mount PlaceAutocompleteElement
      acSlot.replaceChildren();
      const autocomplete = new PlaceAutocompleteElement();
      autocomplete.setAttribute('internal-usage-attribution-ids', ATTRIBUTION_ID);
      autocomplete.placeholder = 'Buscar endereço, ponto de interesse ou cidade…';
      autocomplete.style.width = '100%';
      acSlot.appendChild(autocomplete);

      autocomplete.addEventListener('gmp-select', async ({ placePrediction }) => {
        try {
          if (!placePrediction) return;
          const place = placePrediction.toPlace();
          await place.fetchFields({
            fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
          });
          if (place.viewport) {
            mapInstance.fitBounds(place.viewport);
          } else if (place.location) {
            mapInstance.setCenter(place.location);
            mapInstance.setZoom(16);
          }
          if (place.location) {
            updatePlaceSelection(
              place.displayName || 'Local encontrado',
              place.formattedAddress || '',
              place.location
            );
          }
        } catch (err) {
          notifyQuotaIfMatched(err);
          statusEl.innerHTML = `<span class="tone-err">Erro ao buscar detalhes do local: ${esc(err.message)}</span>`;
        }
      });

      mapInstance.addListener('click', (ev) => {
        if (!ev?.latLng) return;
        const pos = { lat: ev.latLng.lat(), lng: ev.latLng.lng() };
        updatePlaceSelection('Coordenada marcada no mapa', 'Clique manual no mapa', pos);
      });

      container.querySelectorAll('[data-gmp-preset]').forEach((btn) => {
        btn.onclick = () => {
          const [la, ln, label] = btn.dataset.gmpPreset.split(',');
          const pos = { lat: Number(la), lng: Number(ln) };
          mapInstance.setCenter(pos);
          mapInstance.setZoom(12);
          updatePlaceSelection(label, 'Predefinição regional', pos);
        };
      });

      container.querySelector('#gmpMyLocationBtn').onclick = () => {
        if (!navigator.geolocation) {
          api.toast('Geolocalização não suportada neste navegador.');
          return;
        }
        statusEl.textContent = 'Solicitando sua localização atual (autorização do navegador)…';
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            mapInstance.setCenter(p);
            mapInstance.setZoom(15);
            updatePlaceSelection('Minha Localização Atual', `Precisão aproximada: ±${Math.round(pos.coords.accuracy)}m`, p);
            statusEl.textContent = 'Localização atualizada mediante sua permissão.';
          },
          (err) => {
            statusEl.innerHTML = `<span class="tone-warn">Permissão de localização negada ou indisponível (${esc(err.message)}).</span>`;
          },
          { enableHighAccuracy: true, timeout: 8000 }
        );
      };

      statusEl.textContent = 'Mapa operacional. Clique no mapa ou pesquise um local acima.';
    } catch (err) {
      notifyQuotaIfMatched(err);
      statusEl.innerHTML = `<span class="tone-err">Falha ao inicializar Google Maps: ${esc(err.message)}</span>`;
    }
  }

  root.NexusMapsView = {
    mount: mountMapsView,
    setPendingTarget: (target) => {
      pendingTarget = target && Number.isFinite(Number(target.lat)) && Number.isFinite(Number(target.lng))
        ? { lat: Number(target.lat), lng: Number(target.lng), label: String(target.label || ''), mapTypeId: target.mapTypeId || 'hybrid' }
        : null;
    },
  };
}(typeof self !== 'undefined' ? self : this));
