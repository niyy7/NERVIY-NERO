(function (root) {
  const THEMES = {
    cyan: {
      id: 'cyan',
      label: 'Cyan Core',
      primary: '#2ac8ff',
      secondary: '#0d4e8b',
      accent: '#82e4ff',
      bgTop: '#030b18',
      bgBot: '#02050c',
      deskGlow: 'rgba(42, 200, 255, 0.36)',
    },
    amber: {
      id: 'amber',
      label: 'Cyber Amber',
      primary: '#ff8a3d',
      secondary: '#7a2c14',
      accent: '#ffd18c',
      bgTop: '#120806',
      bgBot: '#040307',
      deskGlow: 'rgba(255, 138, 61, 0.35)',
    },
    obsidian: {
      id: 'obsidian',
      label: 'Stealth Obsidian',
      primary: '#7c6cff',
      secondary: '#1d274b',
      accent: '#c4beff',
      bgTop: '#060714',
      bgBot: '#020308',
      deskGlow: 'rgba(124, 108, 255, 0.32)',
    },
  };

  let activeTheme = 'cyan';
  let particleLevel = 75;
  let orbitMode = true;
  let overlayOpen = false;
  let rafId = null;
  let timerId = null;
  let apiRef = null;
  let keyListener = null;
  let rewardRequested = false;

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function drawCockpitCanvas(canvas, t) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(240, Math.round(rect.height || window.innerHeight));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = THEMES[activeTheme] || THEMES.cyan;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, theme.bgTop);
    bg.addColorStop(1, theme.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const isCompact = w < 560;
    const cx = w * 0.5;
    const cy = h * (isCompact ? 0.37 : 0.52);
    const swayX = orbitMode ? Math.sin(t * 0.45) * (isCompact ? 8 : 18) : 0;
    const swayY = orbitMode ? Math.cos(t * 0.32) * (isCompact ? 4 : 8) : 0;

    // Perspective Neon Desk Floor Grid
    ctx.save();
    ctx.strokeStyle = theme.deskGlow;
    ctx.lineWidth = 1;
    const horizonY = h * (isCompact ? 0.47 : 0.62);
    for (let i = -8; i <= 8; i++) {
      const topX = cx + i * (w * 0.045) + swayX * 0.35;
      const botX = cx + i * (w * 0.14) + swayX * 0.8;
      ctx.globalAlpha = Math.max(0.08, 0.34 - Math.abs(i) * 0.03);
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(botX, h);
      ctx.stroke();
    }
    for (let r = 0; r < 7; r++) {
      const frac = Math.pow((r + ((t * 0.4) % 1)) / 7, 1.7);
      const y = horizonY + frac * (h - horizonY);
      ctx.globalAlpha = 0.12 + frac * 0.32;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    // Ambient holographic particles
    const count = Math.round((particleLevel / 100) * 65);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const px = ((Math.sin(i * 73.1 + t * 0.15) * 0.5 + 0.5) * w);
      const py = ((Math.cos(i * 41.7 + t * 0.12) * 0.5 + 0.5) * h * 0.85);
      const rad = 1 + (i % 3) * 0.6;
      ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(t * 1.4 + i));
      ctx.fillStyle = i % 4 === 0 ? '#ffffff' : theme.accent;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Desk Platform Silhouette
    const deskW = Math.min(w * 0.88, 780);
    const deskY = cy + h * (isCompact ? 0.11 : 0.16) + swayY * 0.4;
    ctx.save();
    const deskGrad = ctx.createLinearGradient(cx - deskW / 2, deskY, cx + deskW / 2, deskY + 46);
    deskGrad.addColorStop(0, 'rgba(6, 16, 34, 0.92)');
    deskGrad.addColorStop(0.5, 'rgba(14, 38, 72, 0.96)');
    deskGrad.addColorStop(1, 'rgba(6, 16, 34, 0.92)');
    ctx.fillStyle = deskGrad;
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - deskW * 0.44 + swayX * 0.5, deskY);
    ctx.lineTo(cx + deskW * 0.44 + swayX * 0.5, deskY);
    ctx.lineTo(cx + deskW * 0.52 + swayX * 0.5, deskY + (isCompact ? 28 : 44));
    ctx.lineTo(cx - deskW * 0.52 + swayX * 0.5, deskY + (isCompact ? 28 : 44));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing RGB Desk Edge Keyboard & Mousepad
    const kbW = Math.min(240, deskW * 0.36);
    ctx.fillStyle = theme.deskGlow;
    ctx.fillRect(cx - kbW / 2 + swayX * 0.5, deskY + (isCompact ? 8 : 12), kbW, isCompact ? 10 : 14);
    ctx.strokeStyle = theme.accent;
    ctx.strokeRect(cx - kbW / 2 + swayX * 0.5, deskY + (isCompact ? 8 : 12), kbW, isCompact ? 10 : 14);
    ctx.restore();

    // Triple Holographic Curved Monitors (Left / Center / Right)
    const monW = Math.min(w * 0.26, 220);
    const monH = monW * 0.58;
    const monitors = [
      { ox: -monW * 1.12, oy: -monH * 0.15, tilt: -0.14, title: 'NÚCLEO HOLOGRÁFICO', metric: '99.8% SYNC (DEMO)' },
      { ox: 0, oy: -monH * 0.24, tilt: 0, title: 'NEXUS COCKPIT RIG', metric: 'HOLO-CORE ATIVO' },
      { ox: monW * 1.12, oy: -monH * 0.15, tilt: 0.14, title: 'AMBIENTE VISUAL', metric: theme.label.toUpperCase() },
    ];

    monitors.forEach((m, idx) => {
      const mx = cx + m.ox + swayX * (idx === 1 ? 0.6 : 0.45);
      const my = deskY - monH * 0.72 + m.oy + swayY * 0.5;
      ctx.save();
      ctx.translate(mx, my);
      ctx.transform(1, m.tilt * 0.35, 0, 1, 0, 0);

      // Monitor glass backdrop
      ctx.fillStyle = 'rgba(4, 15, 32, 0.86)';
      ctx.strokeStyle = theme.primary;
      ctx.lineWidth = idx === 1 ? 2 : 1.3;
      ctx.shadowColor = theme.primary;
      ctx.shadowBlur = idx === 1 ? 20 : 12;
      ctx.beginPath();
      ctx.roundRect(-monW / 2, -monH / 2, monW, monH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Monitor interior visual graphics
      ctx.fillStyle = theme.accent;
      ctx.font = `700 ${Math.max(7.5, Math.round(monW * 0.055))}px monospace`;
      ctx.fillText(m.title, -monW / 2 + 8, -monH / 2 + Math.max(13, monH * 0.2), Math.max(20, monW - 16));

      if (idx === 1) {
        // Center pulsing holographic reactor (proportional + clamped positive radius for narrow viewports)
        const r = Math.max(8, Math.min(monW, monH) * 0.25);
        for (let ring = 0; ring < 3; ring++) {
          const ringR = Math.max(2, r * (1 - ring * 0.28));
          ctx.beginPath();
          ctx.arc(0, 8, ringR, t * (ring % 2 === 0 ? 1.2 : -1.5), t * (ring % 2 === 0 ? 1.2 : -1.5) + Math.PI * 1.45);
          ctx.strokeStyle = ring === 0 ? theme.accent : theme.primary;
          ctx.lineWidth = Math.max(1.2, Math.min(2, monW * 0.015));
          ctx.stroke();
        }
        const coreR = Math.max(1.5, Math.min(4, r * 0.26) + Math.sin(t * 4) * 1.1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 8, coreR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Side animated telemetry bars
        const barCount = 7;
        const padX = Math.max(8, monW * 0.08);
        const bw = (monW - padX * 2) / barCount;
        for (let b = 0; b < barCount; b++) {
          const bh = (0.25 + 0.65 * Math.abs(Math.sin(t * 2.2 + b * 0.7 + idx))) * (monH * 0.45);
          ctx.fillStyle = b % 2 === 0 ? theme.primary : theme.accent;
          ctx.fillRect(-monW / 2 + padX + b * bw, monH / 2 - 8 - bh, Math.max(3, bw - 3), bh);
        }
      }
      ctx.restore();
    });

    // PC Tower Case Hologram on Right side of Desk (scaled proportionally)
    const towerScale = Math.min(1, Math.max(0.56, w / 860));
    const towerW = Math.round(56 * towerScale);
    const towerH = Math.round(86 * towerScale);
    const fanR = Math.max(5, Math.round(13 * towerScale));
    const towerX = cx + deskW * 0.42 + swayX * 0.5;
    const towerY = deskY - towerH - 2 + swayY * 0.35;
    ctx.save();
    ctx.fillStyle = 'rgba(5, 14, 28, 0.92)';
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 1.6;
    ctx.fillRect(towerX - towerW / 2, towerY, towerW, towerH);
    ctx.strokeRect(towerX - towerW / 2, towerY, towerW, towerH);
    // Spinning liquid-cooling fans inside tower
    [towerY + towerH * 0.3, towerY + towerH * 0.7].forEach((fy, fi) => {
      ctx.beginPath();
      ctx.arc(towerX, fy, fanR, 0, Math.PI * 2);
      ctx.strokeStyle = theme.accent;
      ctx.stroke();
      for (let bl = 0; bl < 4; bl++) {
        const ang = t * (fi === 0 ? 4.2 : -3.8) + (bl * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(towerX, fy);
        ctx.lineTo(towerX + Math.cos(ang) * (fanR - 2), fy + Math.sin(ang) * (fanR - 2));
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  function startCanvasLoop(canvas) {
    stopLoop();
    const isSoftware = Boolean(navigator.webdriver);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const start = performance.now();

    const frame = () => {
      if (!overlayOpen && !document.getElementById('minePcInlineCanvas')) {
        stopLoop();
        return;
      }
      const elapsed = (performance.now() - start) / 1000;
      drawCockpitCanvas(canvas, elapsed);
      if (reduced) return;
      if (isSoftware) {
        timerId = setTimeout(() => { rafId = requestAnimationFrame(frame); }, 65);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };
    frame();
  }

  function claimFirstVisitReward() {
    if (rewardRequested) return;
    rewardRequested = true;
    fetch('/api/accounts?action=veyra_reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ milestone: 'mine_pc_visit', refId: 'first-visit' }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.credited && apiRef?.onAccountUpdated) {
          apiRef.onAccountUpdated(data.user);
          apiRef.toast?.('+30 VEYRA recebidos pela exploração inicial do Mine PC!');
        }
      })
      .catch(() => {});
  }

  function enterOverlay(api) {
    apiRef = api || apiRef;
    const overlay = document.getElementById('minePcOverlay');
    if (!overlay) return;
    overlayOpen = true;
    overlay.hidden = false;
    overlay.classList.add('entering');
    requestAnimationFrame(() => overlay.classList.remove('entering'));

    renderOverlayShell(overlay);
    claimFirstVisitReward();

    if (keyListener) window.removeEventListener('keydown', keyListener);
    keyListener = (e) => {
      if (e.key === 'Escape' && overlayOpen) {
        exitOverlay();
      }
    };
    window.addEventListener('keydown', keyListener);
  }

  function exitOverlay() {
    const overlay = document.getElementById('minePcOverlay');
    if (!overlay) return;
    overlayOpen = false;
    stopLoop();
    overlay.hidden = true;
    if (keyListener) {
      window.removeEventListener('keydown', keyListener);
      keyListener = null;
    }
    if (apiRef?.getState?.()?.activeView === 'mine-pc') {
      apiRef.navigate?.('central');
    }
  }

  function renderOverlayShell(overlay) {
    const themeButtons = Object.values(THEMES).map((th) => `
      <button class="minepc-theme-btn ${activeTheme === th.id ? 'active' : ''}" data-mpc-theme="${th.id}" type="button">
        ${esc(th.label)}
      </button>
    `).join('');

    overlay.innerHTML = `
      <canvas id="minePcCanvas" class="minepc-canvas" data-testid="minepc-canvas" aria-label="Ambiente imersivo Mine PC NEXUS"></canvas>
      <div class="minepc-hud-top">
        <div class="minepc-brand-pill">
          <span class="minepc-dot"></span>
          <div>
            <strong>MINE PC · AMBIENTE IMERSIVO</strong>
            <small>EXPERIÊNCIA VISUAL INTERNA (SEM ACESSO AO HARDWARE EXTERNO)</small>
          </div>
        </div>
        <div class="minepc-top-actions">
          <button class="secondary-btn minepc-exit-btn" id="minePcExitBtn" type="button">← Voltar ao NEXUS</button>
        </div>
      </div>

      <div class="minepc-hud-bottom">
        <section class="minepc-panel">
          <h4>ESTAÇÃO HOLOGRÁFICA</h4>
          <div class="minepc-theme-row">${themeButtons}</div>
          <label class="minepc-slider-lbl">
            <span>Partículas Ambientais (<b id="minePcPartVal">${particleLevel}%</b>)</span>
            <input id="minePcPartRange" type="range" min="15" max="100" value="${particleLevel}">
          </label>
          <div class="minepc-btn-row">
            <button class="secondary-btn btn-xs" id="minePcOrbitBtn" type="button">${orbitMode ? 'Órbita: Ativa' : 'Órbita: Fixa'}</button>
            <button class="primary-btn btn-xs" id="minePcExitBtn2" type="button">Sair do Modo Imersivo</button>
          </div>
        </section>

        <section class="minepc-panel minepc-disclaimer">
          <h4>TRANSPARÊNCIA DO SISTEMA</h4>
          <p>Modo visual futurista integrado ao NEXUS. Este cockpit holográfico não executa jogos locais, programas externos nem lê sensores físicos do seu computador.</p>
        </section>
      </div>
    `;

    overlay.querySelector('#minePcExitBtn').onclick = exitOverlay;
    overlay.querySelector('#minePcExitBtn2').onclick = exitOverlay;
    overlay.querySelectorAll('[data-mpc-theme]').forEach((b) => {
      b.onclick = () => {
        activeTheme = b.dataset.mpcTheme;
        renderOverlayShell(overlay);
      };
    });
    const range = overlay.querySelector('#minePcPartRange');
    if (range) {
      range.oninput = (e) => {
        particleLevel = Number(e.target.value || 75);
        const lbl = overlay.querySelector('#minePcPartVal');
        if (lbl) lbl.textContent = `${particleLevel}%`;
      };
    }
    const orbitBtn = overlay.querySelector('#minePcOrbitBtn');
    if (orbitBtn) {
      orbitBtn.onclick = () => {
        orbitMode = !orbitMode;
        orbitBtn.textContent = orbitMode ? 'Órbita: Ativa' : 'Órbita: Fixa';
      };
    }

    const canvas = overlay.querySelector('#minePcCanvas');
    startCanvasLoop(canvas);
  }

  function mount(container, api) {
    apiRef = api;
    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">EXPERIÊNCIA GAMER FUTURISTA INTERNA</p>
          <h1>Mine PC</h1>
          <p class="module-sub">Cockpit visual imersivo em tela cheia com iluminação holográfica e identidade NEXUS.</p>
        </div>
        <div class="module-actions">
          <button class="primary-btn" id="minePcEnterFullBtn" type="button">Abrir Mine PC em Tela Cheia</button>
          <button class="secondary-btn" data-nav-back="central" type="button">← Voltar ao NEXUS</button>
        </div>
      </div>
      <section class="holo-panel minepc-preview-card">
        <canvas id="minePcInlineCanvas" class="minepc-inline-canvas" aria-label="Prévia Mine PC"></canvas>
        <div class="minepc-preview-footer">
          <span>Ambiente 100% visual dentro do navegador (sem alegação de controle externo do PC).</span>
          <button class="primary-btn" id="minePcEnterFullBtn2" type="button">Entrar no Cockpit</button>
        </div>
      </section>
    `;
    container.querySelectorAll('[data-nav-back]').forEach((b) => {
      b.onclick = () => api.navigate('central');
    });
    container.querySelector('#minePcEnterFullBtn').onclick = () => enterOverlay(api);
    container.querySelector('#minePcEnterFullBtn2').onclick = () => enterOverlay(api);
    const inlineCanvas = container.querySelector('#minePcInlineCanvas');
    if (inlineCanvas) drawCockpitCanvas(inlineCanvas, 1.4);
    enterOverlay(api);
  }

  root.NexusMinePc = {
    mount,
    enterOverlay,
    exitOverlay,
    isOpen: () => overlayOpen,
  };
}(typeof window !== 'undefined' ? window : globalThis));
