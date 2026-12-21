(function (root) {
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function formatMins(sec) {
    const s = Math.max(0, Math.round(Number(sec || 0)));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${String(rem).padStart(2, '0')}s`;
  }

  let widgetScriptPromise = null;
  function ensureWidgetApi() {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (window.SC?.Widget) return Promise.resolve(window.SC.Widget);
    if (!widgetScriptPromise) {
      widgetScriptPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://w.soundcloud.com/player/api.js';
        s.async = true;
        s.onload = () => resolve(window.SC?.Widget || null);
        s.onerror = () => resolve(null);
        document.head.appendChild(s);
        setTimeout(() => resolve(window.SC?.Widget || null), 3500);
      });
    }
    return widgetScriptPromise;
  }

  let musicState = {
    overview: null,
    activeTrack: null,
    selectedPlaylistId: '',
    playSessionId: '',
    lastTickAt: 0,
    lastReportedSec: 0,
    completedSent: false,
    progressPct: 0,
    loading: false,
    mountedContainer: null,
    mountedApi: null,
  };

  async function apiJson(url, opts = {}, api) {
    const headers = {
      ...(api?.getAuthHeaders ? api.getAuthHeaders() : {}),
      ...(opts.headers || {}),
    };
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.data = data;
      throw err;
    }
    return data;
  }

  async function reportPlayback(eventType, durationSec, positionSec, api) {
    if (!musicState.activeTrack?.url || !musicState.playSessionId) return null;
    try {
      const data = await apiJson('/api/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'playback_event',
          idempotencyKey: musicState.playSessionId,
          eventType,
          completed: eventType === 'complete',
          deltaSeconds: Math.max(0, Math.round(Number(durationSec || 0))),
          url: musicState.activeTrack.url,
          title: musicState.activeTrack.title,
          artist: musicState.activeTrack.artist,
          artworkUrl: musicState.activeTrack.artworkUrl || '',
          positionMs: Math.max(0, Math.round(Number(positionSec || 0) * 1000)),
          durationMs: Math.max(0, Math.round(Number(musicState.activeTrack.durationMs || 0))),
          isPlaying: eventType !== 'complete',
        }),
      }, api);
      if (data.stats && musicState.overview) {
        musicState.overview.myStats = data.stats;
      } else if (data.myStats && musicState.overview) {
        musicState.overview.myStats = data.myStats;
      }
      if (data.veyraReward > 0) {
        api.toast(`+${data.veyraReward} VEYRA por concluir a faixa no SoundCloud Hub!`);
        const authRes = await fetch('/api/auth', { headers: api.getAuthHeaders() }).catch(() => null);
        if (authRes?.ok) {
          const authData = await authRes.json().catch(() => null);
          if (authData?.user) api.onAccountUpdated?.(authData.user);
        }
      }
      return data;
    } catch {
      return null;
    }
  }

  function startTrackPlayback(track, api, container) {
    if (!track || !track.url) return;
    musicState.activeTrack = track;
    musicState.playSessionId = `sc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    musicState.lastTickAt = Date.now();
    musicState.lastReportedSec = 0;
    musicState.completedSent = false;
    musicState.progressPct = 0;
    render(container, api);
    reportPlayback('play', 0, 0, api);
  }

  async function bindSoundCloudWidget(iframeEl, api) {
    const Widget = await ensureWidgetApi();
    if (!Widget || !iframeEl) return;
    try {
      const widget = Widget(iframeEl);
      widget.bind(Widget.Events.PLAY, () => {
        musicState.lastTickAt = Date.now();
      });
      widget.bind(Widget.Events.PLAY_PROGRESS, (evt) => {
        const now = Date.now();
        const rel = Number(evt?.relativePosition || 0);
        musicState.progressPct = Math.round(rel * 100);
        const bar = document.getElementById('musicPlayerProgressFill');
        const lbl = document.getElementById('musicPlayerProgressPct');
        if (bar) bar.style.width = `${musicState.progressPct}%`;
        if (lbl) lbl.textContent = `${musicState.progressPct}%`;

        const deltaSec = Math.floor((now - musicState.lastTickAt) / 1000);
        if (deltaSec >= 10) {
          musicState.lastTickAt = now;
          reportPlayback('progress', Math.min(60, deltaSec), Math.round((evt?.currentPosition || 0) / 1000), api);
        }
      });
      widget.bind(Widget.Events.FINISH, () => {
        if (!musicState.completedSent) {
          musicState.completedSent = true;
          musicState.progressPct = 100;
          reportPlayback('complete', 30, 0, api);
        }
      });
    } catch {
      // Fallback safely when SoundCloud Widget script is blocked
    }
  }

  function render(container, api) {
    const ov = musicState.overview || {
      soundcloud: { oauthConfigured: false, connected: false, redirectUri: '', apiLimitations: '' },
      playlists: [],
      shareEnabled: false,
      myStats: { totalSeconds: 0, completedTracks: 0, totalPlays: 0 },
      myHistory: [],
      sharedActivity: [],
      rankings: [],
    };
    const sc = ov.soundcloud || {};
    const playlists = ov.playlists || [];
    const activePl = playlists.find((p) => p.id === musicState.selectedPlaylistId) || playlists[0] || null;
    if (activePl && !musicState.selectedPlaylistId) {
      musicState.selectedPlaylistId = activePl.id;
    }

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">ECOSSISTEMA MUSICAL · SOUNDCLOUD OFICIAL</p>
          <h1>Música &amp; SoundCloud</h1>
          <p class="module-sub">Playlists públicas, reprodução oficial via SoundCloud Widget API, atividade compartilhada opt-in e assistente musical.</p>
        </div>
        <div class="module-actions">
          <label class="music-share-toggle">
            <input type="checkbox" id="musicShareToggle" ${ov.shareEnabled ? 'checked' : ''}>
            <span>Compartilhar atividade musical</span>
          </label>
          <button class="secondary-btn" data-nav-back="central" type="button">← Voltar</button>
        </div>
      </div>

      <div class="music-stats-strip tabular-nums">
        <div class="veyra-stat-box"><small>FAIXAS OUVIDAS</small><strong>${Number(ov.myStats?.totalPlays || 0)}</strong></div>
        <div class="veyra-stat-box"><small>CONCLUÍDAS (+20 VYR)</small><strong>${Number(ov.myStats?.completedTracks || 0)}</strong></div>
        <div class="veyra-stat-box"><small>TEMPO REGISTRADO</small><strong>${formatMins(ov.myStats?.totalSeconds || 0)}</strong></div>
        <div class="veyra-stat-box"><small>CONTA SOUNDCLOUD</small><strong>${sc.connected ? `@${esc(sc.profile?.username || 'Conectado')}` : 'Não conectada'}</strong></div>
      </div>

      <div class="split-2">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>SoundCloud OAuth &amp; YouTube Music</h3>
            <span class="badge-chip ${sc.connected ? 'tone-ok' : (sc.oauthConfigured ? 'tone-cyan' : 'tone-warn')}">
              ${sc.connected ? 'Conectado' : (sc.oauthConfigured ? 'OAuth Pronto' : 'OAuth Pendente')}
            </span>
          </div>
          ${ov.creatorAccountEmail || sc.creatorAccountEmail ? `
            <p class="panel-note" style="color:#7dd3fc;">
              <strong>Conta Principal do Criador (YouTube &amp; SoundCloud):</strong> ${esc(ov.creatorAccountEmail || sc.creatorAccountEmail)}
            </p>
          ` : ''}
          <p class="panel-note">${esc(sc.apiLimitations || '')}</p>
          ${!sc.oauthConfigured && sc.redirectUri ? `<p class="panel-note">Callback OAuth: <code>${esc(sc.redirectUri)}</code></p>` : ''}
          <div class="panel-actions" style="margin-bottom:12px">
            ${sc.connected
              ? `<button class="danger-btn btn-xs" id="musicDisconnectScBtn" type="button">Desconectar SoundCloud</button>`
              : `<button class="primary-btn btn-xs" id="musicConnectScBtn" type="button">Conectar SoundCloud</button>`}
            <button class="secondary-btn btn-xs" id="musicRefreshBtn" type="button">Atualizar Dados</button>
          </div>

          <label for="musicUrlInput">Carregar Faixa ou Playlist Pública do SoundCloud</label>
          <div class="quick-compose">
            <input id="musicUrlInput" type="url" placeholder="https://soundcloud.com/artista/faixa">
            <button class="primary-btn" id="musicResolveBtn" type="button">Carregar</button>
          </div>

          ${musicState.activeTrack ? `
            <div class="music-player-stage">
              <div class="panel-head-row">
                <div>
                  <strong>${esc(musicState.activeTrack.title)}</strong>
                  <div class="panel-note">${esc(musicState.activeTrack.artist || 'SoundCloud')}</div>
                </div>
                <span class="tabular-nums badge-chip tone-cyan" id="musicPlayerProgressPct">${musicState.progressPct}%</span>
              </div>
              <div class="music-progress-track"><div id="musicPlayerProgressFill" class="music-progress-fill" style="width:${musicState.progressPct}%"></div></div>
              <iframe
                id="musicSoundCloudIframe"
                class="music-sc-iframe"
                title="SoundCloud Official Player"
                allow="autoplay"
                src="${esc(musicState.activeTrack.widgetUrl || `https://w.soundcloud.com/player/?url=${encodeURIComponent(musicState.activeTrack.url)}&color=%232ac8ff&auto_play=false&show_teaser=false`)}">
              </iframe>
              <div class="inline-btns" style="margin-top:8px">
                <button class="secondary-btn btn-xs" id="musicMarkCompletedBtn" type="button">✓ Concluir Faixa (+20 VEYRA)</button>
                <button class="secondary-btn btn-xs" id="musicShareToFlockBtn" type="button">Compartilhar no FLOCK</button>
              </div>
            </div>
          ` : '<p class="empty-msg" style="margin-top:12px">Cole uma URL oficial do soundcloud.com acima ou clique em Tocar em uma playlist.</p>'}
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Playlists &amp; Organização (${playlists.length})</h3>
            <button class="secondary-btn btn-xs" id="musicAskAiBtn" type="button">✦ Music AI</button>
          </div>

          <div class="music-pl-create">
            <input id="musicPlTitleInput" type="text" placeholder="Nome da nova playlist">
            <label class="music-inline-check"><input type="checkbox" id="musicPlPublicCheck" checked> Pública</label>
            <button class="primary-btn btn-xs" id="musicPlCreateBtn" type="button">Criar Playlist</button>
          </div>

          <label for="musicPlSelect">Playlist Selecionada</label>
          <select id="musicPlSelect">
            ${playlists.map((pl) => `<option value="${esc(pl.id)}" ${pl.id === activePl?.id ? 'selected' : ''}>${esc(pl.title)} (${(pl.tracks || []).length} faixas · ${pl.isPublic ? 'Pública' : 'Privada'})</option>`).join('') || '<option value="">Nenhuma playlist criada</option>'}
          </select>

          ${activePl ? `
            <div class="quick-compose" style="margin-top:8px">
              <input id="musicAddTrackUrlInput" type="url" value="${esc(musicState.activeTrack?.url || '')}" placeholder="URL soundcloud.com para adicionar à playlist">
              <button class="secondary-btn btn-xs" id="musicAddTrackBtn" type="button">＋ Faixa</button>
            </div>
            <div class="list-stack" style="margin-top:10px">
              ${(activePl.tracks || []).map((t, idx) => `
                <div class="music-track-row">
                  <div class="music-track-meta">
                    <strong class="tabular-nums">${idx + 1}. ${esc(t.title)}</strong>
                    <small>${esc(t.artist || 'SoundCloud')}</small>
                  </div>
                  <div class="inline-btns">
                    <button class="primary-btn btn-xs" data-play-track="${esc(t.id)}" type="button">▶</button>
                    <button class="secondary-btn btn-xs" data-move-up="${esc(t.id)}" ${idx === 0 ? 'disabled' : ''} type="button">↑</button>
                    <button class="secondary-btn btn-xs" data-move-down="${esc(t.id)}" ${idx === activePl.tracks.length - 1 ? 'disabled' : ''} type="button">↓</button>
                  </div>
                </div>
              `).join('') || '<p class="empty-msg">Playlist vazia. Adicione faixas acima.</p>'}
            </div>
          ` : ''}
        </section>
      </div>

      <div class="split-2" style="margin-top:14px">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Atividade Musical Compartilhada</h3>
            <span class="panel-note">Somente contas opt-in</span>
          </div>
          <div class="list-stack">
            ${(ov.sharedActivity || []).map((a) => {
              const trk = a.currentTrack || a.track || {};
              return `
                <div class="archive-item">
                  <div class="panel-head-row">
                    <strong>${esc(a.displayName)} <small class="tone-muted">@${esc(a.username)}</small></strong>
                    <span class="tabular-nums tone-muted">${new Date(a.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p class="panel-note">♫ ${esc(trk.title || 'Faixa SoundCloud')} — ${esc(trk.artist || 'SoundCloud')}</p>
                </div>
              `;
            }).join('') || '<p class="empty-msg">Nenhum usuário está compartilhando atividade musical no momento.</p>'}
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Ranking Musical Real</h3>
            <span class="panel-note">Baseado em reproduções registradas</span>
          </div>
          <div class="list-stack">
            ${(ov.rankings || []).map((r, i) => `
              <div class="lb-row">
                <div class="lb-row-user">
                  <span class="lb-row-rank tabular-nums">#${i + 1}</span>
                  <div>
                    <strong>${esc(r.displayName)}</strong>
                    <small class="tone-muted"> @${esc(r.username)}</small>
                  </div>
                </div>
                <span class="tabular-nums">${r.completedTracks} faixas · ${formatMins(r.totalSeconds)}</span>
              </div>
            `).join('') || '<p class="empty-msg">Nenhuma reprodução registrada ainda.</p>'}
          </div>
        </section>
      </div>
    `;

    container.querySelectorAll('[data-nav-back]').forEach((b) => {
      b.onclick = () => api.navigate('central');
    });
    container.querySelector('#musicRefreshBtn')?.addEventListener('click', () => loadOverview(container, api));

    const shareToggle = container.querySelector('#musicShareToggle');
    if (shareToggle) {
      shareToggle.onchange = async () => {
        try {
          await apiJson('/api/music', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'toggle_share', shareEnabled: shareToggle.checked }),
          }, api);
          api.toast(shareToggle.checked ? 'Atividade musical visível no FLOCK/Música.' : 'Atividade musical privada.');
          loadOverview(container, api);
        } catch (err) {
          api.toast(err.message);
        }
      };
    }

    container.querySelector('#musicConnectScBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/music?action=oauth_url', {}, api);
        const win = window.open(data.url, 'nexus_sc_oauth', 'width=540,height=680,resizable=yes,scrollbars=yes');
        if (!win) window.location.assign(data.url);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#musicDisconnectScBtn')?.addEventListener('click', async () => {
      try {
        await apiJson('/api/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'disconnect_soundcloud' }),
        }, api);
        api.toast('Conta SoundCloud desconectada.');
        loadOverview(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#musicResolveBtn')?.addEventListener('click', async () => {
      const rawUrl = container.querySelector('#musicUrlInput')?.value.trim();
      if (!rawUrl) return api.toast('Cole uma URL do SoundCloud.');
      try {
        const data = await apiJson(`/api/music?action=resolve_oembed&url=${encodeURIComponent(rawUrl)}`, {}, api);
        startTrackPlayback(data.track, api, container);
      } catch (err) {
        api.toast(err.message);
      }
    });

    const iframeEl = container.querySelector('#musicSoundCloudIframe');
    if (iframeEl) {
      bindSoundCloudWidget(iframeEl, api);
    }

    container.querySelector('#musicMarkCompletedBtn')?.addEventListener('click', async () => {
      if (musicState.completedSent) return api.toast('Esta sessão já foi contabilizada (sem duplicação).');
      musicState.completedSent = true;
      musicState.progressPct = 100;
      await reportPlayback('complete', 30, 30, api);
      loadOverview(container, api);
    });

    container.querySelector('#musicShareToFlockBtn')?.addEventListener('click', async () => {
      if (!musicState.activeTrack) return;
      try {
        await apiJson('/api/flock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_post',
            text: `Ouvindo agora no NEXUS Música: ${musicState.activeTrack.title} — ${musicState.activeTrack.artist}`,
            mediaType: 'soundcloud',
            mediaUrl: musicState.activeTrack.url,
            mediaTitle: musicState.activeTrack.title,
            mediaAuthor: musicState.activeTrack.artist,
          }),
        }, api);
        api.toast('Faixa publicada no feed FLOCK!');
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#musicPlCreateBtn')?.addEventListener('click', async () => {
      const title = container.querySelector('#musicPlTitleInput')?.value.trim();
      const isPublic = Boolean(container.querySelector('#musicPlPublicCheck')?.checked);
      if (!title) return api.toast('Informe o nome da playlist.');
      try {
        const data = await apiJson('/api/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_playlist', title, isPublic }),
        }, api);
        musicState.selectedPlaylistId = data.playlist.id;
        api.toast('Playlist salva!');
        loadOverview(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    const plSel = container.querySelector('#musicPlSelect');
    if (plSel) {
      plSel.onchange = () => {
        musicState.selectedPlaylistId = plSel.value;
        render(container, api);
      };
    }

    container.querySelector('#musicAddTrackBtn')?.addEventListener('click', async () => {
      const trackUrl = container.querySelector('#musicAddTrackUrlInput')?.value.trim();
      if (!activePl || !trackUrl) return api.toast('Informe a URL oficial do soundcloud.com.');
      try {
        await apiJson('/api/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'add_track',
            playlistId: activePl.id,
            url: trackUrl,
            ...(musicState.activeTrack?.url === trackUrl ? {
              title: musicState.activeTrack.title,
              artist: musicState.activeTrack.artist,
              artworkUrl: musicState.activeTrack.artworkUrl || '',
            } : {}),
          }),
        }, api);
        api.toast('Faixa adicionada à playlist!');
        loadOverview(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelectorAll('[data-play-track]').forEach((btn) => {
      btn.onclick = () => {
        const track = (activePl?.tracks || []).find((t) => t.id === btn.dataset.playTrack);
        if (track) startTrackPlayback({ ...track, widgetUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(track.url)}&color=%232ac8ff&auto_play=false&show_teaser=false` }, api, container);
      };
    });

    const reorderTrack = async (trackId, delta) => {
      if (!activePl) return;
      const ids = (activePl.tracks || []).map((t) => t.id);
      const idx = ids.indexOf(trackId);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
      [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
      try {
        await apiJson('/api/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'reorder_tracks', playlistId: activePl.id, orderedIds: ids }),
        }, api);
        loadOverview(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    };

    container.querySelectorAll('[data-move-up]').forEach((btn) => {
      btn.onclick = () => reorderTrack(btn.dataset.moveUp, -1);
    });
    container.querySelectorAll('[data-move-down]').forEach((btn) => {
      btn.onclick = () => reorderTrack(btn.dataset.moveDown, 1);
    });

    container.querySelector('#musicAskAiBtn')?.addEventListener('click', () => {
      window.__nexusMusicContext = activePl
        ? { playlistTitle: activePl.title, tracks: activePl.tracks || [] }
        : (musicState.activeTrack ? { playlistTitle: 'Faixa Atual', tracks: [musicState.activeTrack] } : null);
      const prompt = activePl
        ? `Analise minha playlist "${activePl.title}" e sugira como organizar a sequência de energia e transições.`
        : 'Sugira uma sequência musical para foco e programação usando o SoundCloud Hub.';
      const sel = document.getElementById('agentSelect');
      if (sel) sel.value = 'music-curator';
      api.sendPromptToChat(prompt, 'music-curator');
    });
  }

  async function loadOverview(container, api) {
    musicState.loading = true;
    try {
      const data = await apiJson('/api/music?action=overview', {}, api);
      musicState.overview = data;
      musicState.loading = false;
      render(container, api);
    } catch (err) {
      musicState.loading = false;
      api.toast(err.message);
    }
  }

  function mount(container, api) {
    if (!container) return;
    musicState.mountedContainer = container;
    musicState.mountedApi = api;
    render(container, api);
    loadOverview(container, api);
  }

  function refresh() {
    if (musicState.mountedContainer && musicState.mountedApi) {
      loadOverview(musicState.mountedContainer, musicState.mountedApi);
    }
  }

  root.NexusMusicHub = { mount, refresh };
}(typeof window !== 'undefined' ? window : this));
