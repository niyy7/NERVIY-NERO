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

  const neuralRt = {
    rafId: null,
    rafTimer: null,
    activeContainer: null,
    cam: { x: 0, y: 0, zoom: 1, targetZoom: 1, autoFit: true },
    dragging: false,
    dragMoved: false,
    lastPt: { x: 0, y: 0 },
    pointerWorld: null,
    pointerScreen: null,
    precisionFocus: null,
    telemetryPointer: null,
    radarPointer: null,
    curvePointer: null,
    pinchDist: 0,
    selectedId: null,
    nodes: [],
    pulses: [],
    shockwaves: [],
    sparks: [],
    dust: [],
    latencyHistory: [190, 175, 210, 165, 195],
    worldRadius: 210,
    lastTs: 0,
    cleanupListeners: null,
  };

  function stopNeuralLoop() {
    if (neuralRt.rafTimer) {
      clearTimeout(neuralRt.rafTimer);
      neuralRt.rafTimer = null;
    }
    if (neuralRt.rafId) {
      cancelAnimationFrame(neuralRt.rafId);
      neuralRt.rafId = null;
    }
    if (typeof neuralRt.cleanupListeners === 'function') {
      try { neuralRt.cleanupListeners(); } catch {}
      neuralRt.cleanupListeners = null;
    }
  }

  function injectNeuralStyles() {
    if (document.getElementById('nerviyNeuralLiveStyles')) return;
    const st = document.createElement('style');
    st.id = 'nerviyNeuralLiveStyles';
    st.textContent = `
      .nn-live-stage {
        position: relative; width: 100%; height: clamp(400px, 60vh, 680px);
        border-radius: 18px; overflow: hidden;
        background: radial-gradient(circle at 50% 48%, #0a1f3d 0%, #050c1b 58%, #02050c 100%);
        border: 1px solid rgba(56, 189, 248, 0.3);
        box-shadow: inset 0 0 48px rgba(14, 165, 233, 0.14), 0 14px 36px rgba(2, 6, 20, 0.58);
        touch-action: none; cursor: grab;
        transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nn-live-stage:active { cursor: grabbing; }
      .nn-live-canvas { display: block; width: 100%; height: 100%; }
      .nn-hud-controls {
        position: absolute; right: 12px; top: 12px; z-index: 3;
        display: flex; flex-direction: column; gap: 6px;
      }
      .nn-hud-btn {
        min-width: 42px; min-height: 42px; border-radius: 11px;
        background: rgba(8, 17, 34, 0.88); color: #f1f5f9;
        border: 1px solid rgba(148, 163, 184, 0.34);
        font-size: 16px; font-weight: 800; cursor: pointer;
        backdrop-filter: blur(10px);
        display: inline-flex; align-items: center; justify-content: center;
        transition: transform 140ms cubic-bezier(0.16, 1, 0.3, 1), border-color 140ms ease;
      }
      .nn-hud-btn:hover { border-color: #38bdf8; color: #fff; }
      .nn-hud-btn:active { transform: scale(0.92); }
      .nn-hud-stats {
        position: absolute; left: 12px; bottom: 12px; z-index: 3;
        padding: 7px 13px; border-radius: 10px;
        background: rgba(5, 11, 24, 0.88); border: 1px solid rgba(56, 189, 248, 0.32);
        font-size: 11.5px; font-weight: 600; color: #e0f2fe; font-variant-numeric: tabular-nums;
        pointer-events: none; backdrop-filter: blur(8px);
      }
      .nn-matrix-canvas-wrap {
        position: relative; width: 256px; height: 256px; margin: 0 auto;
        touch-action: none; cursor: pointer;
      }
      .nn-matrix-canvas { display: block; width: 100%; height: 100%; }
      .nn-telemetry-wrap {
        margin-top: 12px; padding: 11px 13px; border-radius: 13px;
        background: linear-gradient(160deg, rgba(6, 14, 30, 0.94), rgba(10, 20, 42, 0.9));
        border: 1px solid rgba(56, 189, 248, 0.24);
        transition: border-color 160ms ease, transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nn-telemetry-wrap:hover { border-color: rgba(56, 189, 248, 0.45); }
      .nn-telemetry-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 6px; font-size: 11.5px; font-weight: 700; color: #bae6fd;
        letter-spacing: 0.04em; text-transform: uppercase;
      }
      .nn-telemetry-canvas {
        display: block; width: 100%; height: 114px; touch-action: none; cursor: crosshair;
      }
      .nn-charts-duo {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px;
      }
      .nn-chart-box {
        position: relative; width: 100%; height: 250px; touch-action: none; cursor: crosshair;
      }
      .nn-chart-canvas { display: block; width: 100%; height: 100%; }
      @media (max-width: 820px) {
        .nn-charts-duo { grid-template-columns: 1fr; }
      }
      .nn-err-action-btn {
        background: rgba(239, 68, 68, 0.18); color: #fecaca;
        border: 1px solid rgba(239, 68, 68, 0.5);
        border-radius: 10px; padding: 9px 13px; min-height: 42px;
        font-size: 12.5px; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; gap: 6px;
        transition: transform 140ms cubic-bezier(0.16, 1, 0.3, 1), background 140ms ease;
      }
      .nn-err-action-btn:hover { background: rgba(239, 68, 68, 0.3); color: #fff; }
      .nn-err-action-btn:active { transform: scale(0.96); }
      .nn-swarm-wrap {
        width: 100%; overflow-x: auto; overflow-y: visible;
      }
      .nn-swarm-wrap svg {
        display: block; width: 100%; height: auto; max-height: none !important;
      }
      .neural-node {
        transition: opacity 150ms ease;
      }
      .neural-node rect {
        transition: filter 160ms ease, stroke-width 160ms ease;
      }
      .neural-node:hover rect, .neural-node.is-touched rect {
        filter: drop-shadow(0 0 8px rgba(56, 189, 248, 0.72));
        stroke-width: 2.3;
      }
      .nn-swarm-touch-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-top: 8px; padding: 8px 11px; border-radius: 10px;
        background: rgba(7, 17, 34, 0.85); border: 1px solid rgba(56, 189, 248, 0.22);
        font-size: 12px; color: #cbd5e1;
      }
      .nn-panel-reactive {
        transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), border-color 180ms ease;
      }
      .nn-panel-reactive:active { transform: scale(0.994); }
    `;
    document.head.appendChild(st);
  }

  function computePrecisionMetrics(state) {
    const missions = Array.isArray(state.missions) ? state.missions : [];
    const totalSteps = missions.reduce((acc, m) => acc + (m.steps?.length || 0), 0);
    const doneSteps = missions.reduce((acc, m) => acc + (m.steps?.filter((s) => s.done).length || 0), 0);
    const checks = Number(state.checksRun || 0);
    const logErrors = Array.isArray(state.errorLogs) ? state.errorLogs.length : 0;
    const qaState = root.NerviyBugAgent?.getState?.();
    const qaOcc = Number(qaState?.openOccurrenceCount || 0);
    const errors = Math.max(logErrors, qaOcc);
    const uniqueErrors = Number(qaState?.openUniqueCount || 0);
    let ratio = null;
    if (totalSteps > 0 || checks > 0 || errors > 0) {
      const okCount = doneSteps + checks;
      const totalCount = totalSteps + checks + errors;
      ratio = totalCount > 0 ? Math.max(0, Math.min(1, okCount / totalCount)) : null;
    }
    return {
      totalSteps,
      doneSteps,
      pending: Math.max(0, totalSteps - doneSteps),
      checks,
      errors,
      uniqueErrors,
      ratio,
      pctLabel: ratio === null ? '—' : `${Math.round(ratio * 100)}%`,
    };
  }

  function drawMatrixCanvas(canvas, metrics, t) {
    if (!canvas) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const size = 256;
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const ratio = metrics.ratio ?? 0;
    const errRatio = metrics.errors > 0 ? Math.min(0.65, metrics.errors / Math.max(1, metrics.doneSteps + metrics.checks + metrics.errors)) : 0;
    const focus = neuralRt.precisionFocus;

    const bg = ctx.createRadialGradient(cx, cy, 14, cx, cy, 124);
    bg.addColorStop(0, focus === 'errors' ? 'rgba(248, 113, 113, 0.25)' : 'rgba(56, 189, 248, 0.28)');
    bg.addColorStop(0.55, 'rgba(14, 165, 233, 0.09)');
    bg.addColorStop(1, 'rgba(2, 6, 18, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.fill();

    // Graduated outer instrument dial ticks
    ctx.save();
    for (let k = 0; k < 60; k += 1) {
      const a = (k / 60) * Math.PI * 2;
      const major = k % 5 === 0;
      const r0 = major ? 110 : 114;
      const r1 = 120;
      ctx.strokeStyle = major ? 'rgba(125, 211, 252, 0.48)' : 'rgba(125, 211, 252, 0.18)';
      ctx.lineWidth = major ? 1.5 : 0.85;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();

    const startAng = -Math.PI / 2;
    ctx.lineCap = 'round';
    ctx.lineWidth = focus ? 5.8 : 4.8;
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.84)';
    ctx.beginPath();
    ctx.arc(cx, cy, 105, 0, Math.PI * 2);
    ctx.stroke();

    if (ratio > 0.01) {
      const okGrad = ctx.createLinearGradient(cx - 105, cy - 105, cx + 105, cy + 105);
      okGrad.addColorStop(0, '#0ea5e9');
      okGrad.addColorStop(0.55, '#38bdf8');
      okGrad.addColorStop(1, '#34d399');
      ctx.strokeStyle = okGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 105, startAng, startAng + Math.PI * 2 * ratio);
      ctx.stroke();
    }
    if (errRatio > 0.01) {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
      ctx.beginPath();
      ctx.arc(cx, cy, 105, startAng - Math.PI * 2 * errRatio, startAng);
      ctx.stroke();
    }

    const sweepAng = (t * 0.00125) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweepAng);
    const cone = ctx.createLinearGradient(0, 0, 99, 0);
    cone.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    cone.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 99, -0.4, 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    [42, 58, 74, 91].forEach((r, ri) => {
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.24 - ri * 0.03})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    const rings = [42, 58, 74, 91];
    const totalDots = rings.reduce((a, _r, ri) => a + (14 + ri * 6), 0);
    const okDots = Math.round(ratio * totalDots);
    const errDots = Math.round(errRatio * totalDots);
    let idx = 0;

    rings.forEach((r, ri) => {
      const count = 14 + ri * 6;
      for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2 + Math.sin(t * 0.00045 + ri) * 0.04;
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        const diff = Math.abs(Math.atan2(Math.sin(ang - sweepAng), Math.cos(ang - sweepAng)));
        const radarBoost = Math.max(0, 1 - diff / 0.55);

        let color = `rgba(148, 197, 253, ${(0.2 + radarBoost * 0.25).toFixed(3)})`;
        let glowCol = null;
        let dotR = 2.1 + radarBoost * 0.85;
        if (idx < okDots) {
          color = `rgba(56, 189, 248, ${(0.88 + radarBoost * 0.12).toFixed(3)})`;
          glowCol = 'rgba(56, 189, 248, 0.34)';
          dotR = 2.75 + radarBoost * 1.15;
        } else if (idx >= totalDots - errDots && errDots > 0) {
          color = `rgba(248, 113, 113, ${(0.82 + radarBoost * 0.18).toFixed(3)})`;
          glowCol = 'rgba(248, 113, 113, 0.36)';
          dotR = 2.7 + radarBoost * 1.05;
        }

        if (glowCol) {
          ctx.fillStyle = glowCol;
          ctx.beginPath();
          ctx.arc(x, y, dotR * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fill();
        idx += 1;
      }
    });

    const pulse = 31 + Math.sin(t * 0.0028) * 1.5;
    const coreGrad = ctx.createRadialGradient(cx - 5, cy - 8, 3, cx, cy, pulse + 4);
    coreGrad.addColorStop(0, focus === 'errors' ? 'rgba(248, 113, 113, 0.52)' : 'rgba(56, 189, 248, 0.48)');
    coreGrad.addColorStop(0.55, focus === 'errors' ? 'rgba(185, 28, 28, 0.32)' : 'rgba(14, 165, 233, 0.26)');
    coreGrad.addColorStop(1, 'rgba(6, 20, 46, 0.97)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = focus === 'errors' ? 'rgba(252, 165, 165, 0.92)' : 'rgba(125, 211, 252, 0.92)';
    ctx.lineWidth = 1.9;
    ctx.stroke();

    let centerVal = metrics.pctLabel;
    let centerLbl = 'PRECISÃO';
    if (focus === 'errors') {
      centerVal = String(metrics.errors);
      centerLbl = 'ERROS REAIS';
    } else if (focus === 'checks') {
      centerVal = String(metrics.doneSteps + metrics.checks);
      centerLbl = 'CHECKS OK';
    } else if (focus === 'pending') {
      centerVal = String(metrics.pending);
      centerLbl = 'PENDENTES';
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 18.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centerVal, cx, cy - 3);
    ctx.fillStyle = focus === 'errors' ? '#fca5a5' : '#93c5fd';
    ctx.font = '700 8px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(centerLbl, cx, cy + 13);
  }

  function drawTelemetryChartCanvas(canvas, metrics, state, t) {
    if (!canvas) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 114;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let gy = 20; gy < h - 14; gy += 22) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const servSnap = root.NexusServionUi?.getSnapshot?.() || {};
    const lessonsCount = Array.isArray(servSnap.lessons) ? servSnap.lessons.length : 0;
    const bars = [
      { label: 'Checks', val: metrics.doneSteps + metrics.checks, max: Math.max(25, metrics.doneSteps + metrics.checks + 5), colA: '#0ea5e9', colB: '#38bdf8' },
      { label: 'Erros', val: metrics.errors, max: Math.max(25, metrics.errors + 4), colA: '#dc2626', colB: '#f87171' },
      { label: 'Lições', val: lessonsCount, max: Math.max(12, lessonsCount + 4), colA: '#8b5cf6', colB: '#c4b5fd' },
      { label: 'Ping ms', val: Number(state.serverPingMs || 190), max: 1200, colA: '#059669', colB: '#34d399' },
    ];

    const tp = neuralRt.telemetryPointer;
    const leftW = Math.round(w * 0.54);
    const barGap = 25;
    bars.forEach((b, i) => {
      const y = 9 + i * barGap;
      const pct = Math.max(0.06, Math.min(1, b.val / Math.max(1, b.max)));
      const isHit = tp && tp.x <= leftW && tp.y >= y - 4 && tp.y <= y + 17;

      if (isHit) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.beginPath();
        ctx.roundRect(0, y - 3, leftW, 19, 6);
        ctx.fill();
      }

      ctx.fillStyle = isHit ? '#ffffff' : '#cbd5e1';
      ctx.font = `${isHit ? '700' : '600'} 10.5px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, 4, y + 6.5);

      const trackX = 56;
      const trackW = Math.max(40, leftW - trackX - 34);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.beginPath();
      ctx.roundRect(trackX, y + 2, trackW, 9, 4.5);
      ctx.fill();

      const grad = ctx.createLinearGradient(trackX, 0, trackX + trackW * pct, 0);
      grad.addColorStop(0, b.colA);
      grad.addColorStop(1, b.colB);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(trackX, y + 2, Math.max(7, trackW * pct), 9, 4.5);
      ctx.fill();

      ctx.fillStyle = b.label === 'Erros' && b.val > 0 ? '#fca5a5' : '#e2e8f0';
      ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(String(b.val), leftW - 4, y + 6.5);
    });

    const spX = leftW + 10;
    const spW = Math.max(60, w - spX - 4);
    const spH = h - 24;
    ctx.fillStyle = 'rgba(4, 9, 20, 0.78)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(spX, 4, spW, spH, 9);
    ctx.fill();
    ctx.stroke();

    const baseLat = Number(state.lastApiLatencyMs || state.serverPingMs || 190);
    const hist = neuralRt.latencyHistory;
    if (hist.length < 18) {
      while (hist.length < 18) hist.push(baseLat + Math.round((Math.random() - 0.5) * 45));
    }
    const maxV = Math.max(280, ...hist, baseLat);
    const pts = hist.map((val, idx) => {
      const jitter = Math.sin(t * 0.004 + idx * 0.9) * 12;
      const x = spX + 7 + (idx / Math.max(1, hist.length - 1)) * (spW - 14);
      const y = 10 + (1 - Math.max(0.08, Math.min(0.95, (val + jitter) / maxV))) * (spH - 16);
      return { x, y, val: Math.round(val) };
    });

    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(pts[pts.length - 1].x, spH + 2);
    ctx.lineTo(pts[0].x, spH + 2);
    ctx.closePath();
    const areaG = ctx.createLinearGradient(0, 8, 0, spH + 4);
    areaG.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
    areaG.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = areaG;
    ctx.fill();

    let focusPt = pts[pts.length - 1];
    if (tp && tp.x >= spX && tp.x <= spX + spW) {
      let bestD = Infinity;
      for (const p of pts) {
        const d = Math.abs(p.x - tp.x);
        if (d < bestD) { bestD = d; focusPt = p; }
      }
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(focusPt.x, 6);
      ctx.lineTo(focusPt.x, spH + 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(focusPt.x, focusPt.y, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    const latLabel = tp && tp.x >= spX ? `Ponto: ${focusPt.val}ms` : `IA ${state.lastApiLatencyMs ? `${state.lastApiLatencyMs}ms` : 'pronta'}`;
    ctx.fillText(latLabel, spX + 7, h - 7);
  }

  function drawSkillRadarCanvas(canvas, t) {
    if (!canvas) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 250;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const snap = root.NexusServionUi?.getSnapshot?.() || {};
    const nm = snap.neuralModel || {};
    const skills = nm.skills || {};
    const axes = [
      { key: 'speak', label: 'Falar', xp: Number(skills.speak?.xp || 10), col: '#38bdf8' },
      { key: 'work', label: 'Trabalho', xp: Number(skills.work?.xp || 10), col: '#34d399' },
      { key: 'code', label: 'Código', xp: Number(skills.code?.xp || 12), col: '#a78bfa' },
      { key: 'read', label: 'Leitura', xp: Number(skills.read?.xp || 10), col: '#fbbf24' },
      { key: 'plan', label: 'Planos', xp: Number(skills.plan?.xp || 14), col: '#f472b6' },
      { key: 'idea', label: 'Ideias', xp: Number(skills.idea?.xp || 10), col: '#22d3ee' },
    ];
    const maxXp = Math.max(40, ...axes.map((a) => a.xp * 1.15));
    const cx = w * 0.5;
    const cy = h * 0.56;
    const radius = Math.min(w * 0.28, h * 0.30);

    // Concentric web rings
    [0.25, 0.5, 0.75, 1].forEach((lv, li) => {
      ctx.beginPath();
      axes.forEach((_ax, i) => {
        const ang = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
        const px = cx + Math.cos(ang) * radius * lv;
        const py = cy + Math.sin(ang) * radius * lv;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = li === 3 ? 'rgba(56, 189, 248, 0.36)' : 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = li === 3 ? 1.3 : 0.9;
      ctx.stroke();
    });

    // Axis spokes
    axes.forEach((ax, i) => {
      const ang = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
      const ex = cx + Math.cos(ang) * radius;
      const ey = cy + Math.sin(ang) * radius;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    });

    // Live breathing neural polygon
    const polyPts = axes.map((ax, i) => {
      const ang = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
      const breath = 0.025 * Math.sin(t * 0.0024 + i * 1.1);
      const norm = Math.max(0.18, Math.min(1, ax.xp / maxXp + breath));
      return {
        x: cx + Math.cos(ang) * radius * norm,
        y: cy + Math.sin(ang) * radius * norm,
        lx: cx + Math.cos(ang) * (radius + 22),
        ly: cy + Math.sin(ang) * (radius + 19),
        ax,
      };
    });

    ctx.beginPath();
    polyPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    const fillG = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    fillG.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    fillG.addColorStop(1, 'rgba(167, 139, 250, 0.16)');
    ctx.fillStyle = fillG;
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pointer hover vertex selection
    const rp = neuralRt.radarPointer;
    let focusPt = null;
    if (rp) {
      let best = Infinity;
      for (const p of polyPts) {
        const d = Math.hypot(rp.x - p.x, rp.y - p.y);
        if (d < 46 && d < best) { best = d; focusPt = p; }
      }
    }

    polyPts.forEach((p) => {
      const active = focusPt && focusPt.ax.key === p.ax.key;
      ctx.fillStyle = p.ax.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, active ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.fillStyle = active ? '#ffffff' : '#e2e8f0';
      ctx.font = `${active ? '700' : '600'} 10.5px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${p.ax.label} (${Math.round(p.ax.xp)})`, p.lx, p.ly);
    });

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`MODELO NERVIY · ÉPOCA ${Number(nm.epoch || 1)} · ACC ${Math.round(Number(nm.accuracyPct || 86))}%`, 8, 12);
    if (focusPt) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`${focusPt.ax.label}: ${Math.round(focusPt.ax.xp)} XP`, w - 8, 12);
    }
  }

  function drawTrainingCurveCanvas(canvas, metrics, t) {
    if (!canvas) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 250;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const snap = root.NexusServionUi?.getSnapshot?.() || {};
    const nm = snap.neuralModel || {};
    const epoch = Math.max(1, Number(nm.epoch || 1));
    const acc = Math.max(62, Math.min(99.4, Number(nm.accuracyPct || 86.4)));
    const loss = Math.max(0.02, Math.min(0.65, Number(nm.loss || 0.14)));

    const qaState = root.NerviyBugAgent?.getState?.() || {};
    const openReports = (qaState.reports || []).filter((r) => r.status !== 'resolved');
    const resolvedReports = (qaState.reports || []).filter((r) => r.status === 'resolved');

    // Top half: Accuracy & Loss epoch progression chart
    const padL = 34;
    const padR = 12;
    const topY = 24;
    const chartH = Math.round(h * 0.48);
    const chartW = Math.max(80, w - padL - padR);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
    ctx.lineWidth = 1;
    [0, 0.5, 1].forEach((frac) => {
      const gy = topY + frac * chartH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + chartW, gy);
      ctx.stroke();
    });

    const steps = 12;
    const accPts = [];
    const lossPts = [];
    for (let i = 0; i < steps; i += 1) {
      const frac = i / (steps - 1);
      const wave = Math.sin(t * 0.002 + i * 0.6) * 1.1;
      const aVal = Math.min(99.4, (acc - 18 * (1 - frac)) + wave);
      const lVal = Math.max(0.02, loss + (0.36 * (1 - frac)));
      const px = padL + frac * chartW;
      accPts.push({ x: px, y: topY + (1 - (aVal - 50) / 50) * chartH, val: aVal, loss: lVal, ep: Math.max(1, Math.round(epoch * frac)) });
      lossPts.push({ x: px, y: topY + (1 - Math.min(1, lVal / 0.65)) * chartH });
    }

    // Accuracy line & gradient fill
    ctx.beginPath();
    accPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Loss line
    ctx.beginPath();
    lossPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 1.7;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    const cp = neuralRt.curvePointer;
    let hoverAcc = accPts[accPts.length - 1];
    if (cp && cp.x >= padL && cp.x <= padL + chartW && cp.y <= topY + chartH + 14) {
      let best = Infinity;
      for (const p of accPts) {
        const d = Math.abs(p.x - cp.x);
        if (d < best) { best = d; hoverAcc = p; }
      }
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverAcc.x, topY);
      ctx.lineTo(hoverAcc.x, topY + chartH);
      ctx.stroke();
    }

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(hoverAcc.x, hoverAcc.y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`ACC ${hoverAcc.val.toFixed(1)}% · LOSS ${hoverAcc.loss.toFixed(3)}`, padL, 12);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('100%', 2, topY + 6);
    ctx.fillText('50%', 6, topY + chartH);

    // Bottom half: Bug Breakdown & Training Health bars
    const barBaseY = topY + chartH + 22;
    const critCount = openReports.filter((r) => r.severity === 'critical' || r.severity === 'high').length;
    const medCount = openReports.filter((r) => r.severity === 'medium' || r.severity === 'low').length;
    const items = [
      { label: 'Críticos/Altos', val: critCount, col: '#f87171', max: Math.max(10, metrics.errors + 2) },
      { label: 'Médios/Baixos', val: medCount, col: '#fbbf24', max: Math.max(10, metrics.errors + 2) },
      { label: 'Resolvidos QA', val: resolvedReports.length, col: '#34d399', max: Math.max(10, resolvedReports.length + metrics.errors + 2) },
    ];
    items.forEach((it, idx) => {
      const y = barBaseY + idx * 24;
      const pct = Math.max(0.04, Math.min(1, it.val / it.max));
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.label, 4, y + 6);

      const bx = 94;
      const bw = Math.max(50, w - bx - 40);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(bx, y + 2, bw, 8, 4);
      ctx.fill();

      ctx.fillStyle = it.col;
      ctx.beginPath();
      ctx.roundRect(bx, y + 2, Math.max(6, bw * pct), 8, 4);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(String(it.val), w - 6, y + 6);
    });
  }

  function collectBrainItems(state, filter = 'all') {
    const items = [];
    const memList = Array.isArray(state?.memory)
      ? state.memory
      : (Array.isArray(state?.memory?.items) ? state.memory.items : []);
    const projList = Array.isArray(state?.projects) ? state.projects : [];
    const missList = Array.isArray(state?.missions) ? state.missions : [];
    const cardList = Array.isArray(state?.cards) ? state.cards : [];
    const refList = Array.isArray(state?.references) ? state.references : [];

    if (filter === 'all' || filter === 'memory') {
      memList.forEach((m, i) => items.push({
        id: `mem-${i}`,
        kind: 'memory',
        label: m.category || 'Memória',
        text: m.text || m.title || 'Memória salva',
        color: '#2ac8ff',
        nav: 'memory',
      }));
    }
    if (filter === 'all' || filter === 'projects') {
      projList.forEach((p, i) => items.push({
        id: `proj-${i}`,
        kind: 'projects',
        label: 'Projeto',
        text: `${p.name || 'Projeto'}${p.stack ? ` · ${p.stack}` : ''}`,
        color: '#60a5fa',
        nav: 'projects',
      }));
    }
    if (filter === 'all' || filter === 'missions') {
      missList.forEach((m, i) => items.push({
        id: `miss-${i}`,
        kind: 'missions',
        label: 'Missão',
        text: `${m.title || 'Missão'} (${m.status || 'ativa'})`,
        color: '#34d399',
        nav: 'missions',
      }));
    }
    if (filter === 'all' || filter === 'cards') {
      cardList.forEach((c, i) => items.push({
        id: `card-${i}`,
        kind: 'cards',
        label: 'Card',
        text: c.title || 'Card',
        color: '#a78bfa',
        nav: 'skills',
      }));
    }
    if (filter === 'all' || filter === 'references') {
      refList.forEach((r, i) => items.push({
        id: `ref-${i}`,
        kind: 'references',
        label: 'Ref',
        text: r.title || 'Referência',
        color: '#fbbf24',
        nav: 'references',
      }));
    }
    if (filter === 'all' || filter === 'lessons') {
      const snap = root.NexusServionUi?.getSnapshot?.();
      (snap?.lessons || []).forEach((l, i) => items.push({
        id: `lesson-${i}`,
        kind: 'lessons',
        label: 'Lição NERVIY',
        text: l.title || 'Lição verificada',
        color: '#f472b6',
        nav: 'servion',
      }));
    }
    if (filter === 'all' || filter === 'bugs') {
      const bugReports = (root.NerviyBugAgent?.getState?.()?.reports || []).filter((r) => r.status !== 'resolved');
      bugReports.slice(0, 40).forEach((b, i) => items.push({
        id: `bug-${b.id || i}`,
        kind: 'bugs',
        label: `Bug (${b.severity || 'medium'})`,
        text: b.title || 'Erro detectado',
        color: '#f87171',
        nav: 'servion',
        fixPrompt: b.fixPrompt || '',
      }));
    }
    return items;
  }

  function layoutNeuralNodes(items) {
    const count = items.length;
    const baseRadius = Math.max(210, 148 + Math.sqrt(Math.max(1, count)) * 68);
    neuralRt.worldRadius = baseRadius + 114;
    const golden = 2.399963229728653;

    neuralRt.nodes = items.map((it, i) => {
      const t = (i + 1) / Math.max(1, count);
      const r = 88 + Math.sqrt(t) * (baseRadius - 66);
      const ang = i * golden;
      return {
        ...it,
        x: Math.cos(ang) * r,
        y: Math.sin(ang) * r,
        rx: Math.cos(ang) * r,
        ry: Math.sin(ang) * r,
        vx: 0,
        vy: 0,
        sx: 0,
        sy: 0,
        scrR: 10,
        radius: it.kind === 'bugs' ? 11 : 9.5,
        phase: i * 0.73 + (it.text.length % 5),
        energy: 0,
        dendriteAngle: ang + Math.PI,
      };
    });

    if (neuralRt.dust.length < 110) {
      neuralRt.dust = Array.from({ length: 115 }, () => ({
        x: (Math.random() - 0.5) * 2.5,
        y: (Math.random() - 0.5) * 2.5,
        s: 0.7 + Math.random() * 1.6,
        a: 0.14 + Math.random() * 0.34,
        ph: Math.random() * Math.PI * 2,
      }));
    }
  }

  function fireSynapticRipple(originNode, customPt = null) {
    const startX = originNode ? (originNode.rx ?? originNode.x) : (customPt ? customPt.x : 0);
    const startY = originNode ? (originNode.ry ?? originNode.y) : (customPt ? customPt.y : 0);
    if (originNode) originNode.energy = 1;
    neuralRt.shockwaves.push({
      x: startX,
      y: startY,
      r: 8,
      maxR: originNode ? 185 : Math.min(360, neuralRt.worldRadius * 0.92),
      alpha: 0.9,
      color: originNode?.color || '#38bdf8',
    });
    for (let s = 0; s < 10; s += 1) {
      const a = (s / 10) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 2.2;
      neuralRt.sparks.push({
        x: startX,
        y: startY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1,
        color: originNode?.color || '#7dd3fc',
      });
    }
    const targets = originNode
      ? neuralRt.nodes
          .filter((n) => n.id !== originNode.id && (n.kind === originNode.kind || Math.hypot(n.x - startX, n.y - startY) < 220))
          .slice(0, 16)
      : neuralRt.nodes.slice(0, 16);
    for (const tgt of targets) {
      neuralRt.pulses.push({
        ax: startX,
        ay: startY,
        bx: tgt.rx ?? tgt.x,
        by: tgt.ry ?? tgt.y,
        t: 0,
        spd: 0.018 + Math.random() * 0.016,
        color: originNode?.color || tgt.color || '#38bdf8',
      });
    }
  }

  function fitNeuralCamera(canvas) {
    if (!canvas) return;
    const w = canvas.clientWidth || 420;
    const h = canvas.clientHeight || 400;
    const fitScale = Math.min(w, h) / (neuralRt.worldRadius * 2.04);
    neuralRt.cam.x = 0;
    neuralRt.cam.y = 0;
    neuralRt.cam.targetZoom = Math.max(0.24, Math.min(1.55, fitScale));
    if (neuralRt.cam.autoFit) neuralRt.cam.zoom = neuralRt.cam.targetZoom;
  }

  function traceLivingSoma(ctx, cx, cy, r, t, phase) {
    const steps = 18;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const wob = 1 + Math.sin(a * 3 + t * 0.0021 + phase) * 0.08 + Math.cos(a * 5 - t * 0.0016 + phase) * 0.05;
      const px = cx + Math.cos(a) * r * wob;
      const py = cy + Math.sin(a) * r * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawNeuralBrainCanvas(canvas, t, dt) {
    if (!canvas) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = canvas.clientWidth || 420;
    const h = canvas.clientHeight || 400;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      if (neuralRt.cam.autoFit) fitNeuralCamera(canvas);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const fs = Math.max(0.5, Math.min(2.2, dt / 16.666));
    neuralRt.cam.zoom += (neuralRt.cam.targetZoom - neuralRt.cam.zoom) * Math.min(1, 0.16 * fs);

    for (const d of neuralRt.dust) {
      const tw = 0.55 + 0.45 * Math.sin(t * 0.0018 + d.ph);
      const px = w * 0.5 + d.x * Math.max(w, h) * 0.48 - neuralRt.cam.x * 0.12;
      const py = h * 0.5 + d.y * Math.max(w, h) * 0.48 - neuralRt.cam.y * 0.12;
      ctx.fillStyle = `rgba(125, 211, 252, ${(d.a * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, d.s, 0, Math.PI * 2);
      ctx.fill();
    }

    const ox = w * 0.5 + neuralRt.cam.x;
    const oy = h * 0.5 + neuralRt.cam.y;
    const zoom = neuralRt.cam.zoom;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(zoom, zoom);

    const amb = ctx.createRadialGradient(0, 0, 24, 0, 0, neuralRt.worldRadius);
    amb.addColorStop(0, 'rgba(14, 165, 233, 0.14)');
    amb.addColorStop(0.55, 'rgba(15, 35, 72, 0.07)');
    amb.addColorStop(1, 'rgba(2, 6, 18, 0)');
    ctx.fillStyle = amb;
    ctx.beginPath();
    ctx.arc(0, 0, neuralRt.worldRadius, 0, Math.PI * 2);
    ctx.fill();

    [neuralRt.worldRadius * 0.42, neuralRt.worldRadius * 0.72, neuralRt.worldRadius * 0.96].forEach((r, ri) => {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.16 - ri * 0.03})`;
      ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([4 / zoom, 8 / zoom]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    const nodes = neuralRt.nodes;
    const invZoom = 1 / Math.max(0.45, zoom);

    // Elastic touch-spring physics + curved axons
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      const wobbleX = Math.sin(t * 0.00085 + n.phase) * 4.4;
      const wobbleY = Math.cos(t * 0.00075 + n.phase) * 4.4;
      const targetX = n.x + wobbleX;
      const targetY = n.y + wobbleY;

      let forceX = (targetX - n.rx) * 0.095;
      let forceY = (targetY - n.ry) * 0.095;

      if (neuralRt.pointerWorld) {
        const dx = n.rx - neuralRt.pointerWorld.x;
        const dy = n.ry - neuralRt.pointerWorld.y;
        const pd = Math.hypot(dx, dy);
        const reach = 105 / Math.max(0.4, Math.min(1.2, zoom));
        if (pd < reach && pd > 0.5) {
          const strength = 1 - pd / reach;
          n.energy = Math.max(n.energy, strength * 0.8);
          const push = (neuralRt.dragging ? 1.8 : 0.85) * strength;
          forceX += (dx / pd) * push;
          forceY += (dy / pd) * push;
        }
      }

      n.vx = (n.vx + forceX * fs) * Math.pow(0.84, fs);
      n.vy = (n.vy + forceY * fs) * Math.pow(0.84, fs);
      n.rx += n.vx * fs;
      n.ry += n.vy * fs;

      if (n.energy > 0.005) n.energy *= Math.pow(0.955, fs);
      else n.energy = 0;

      const mx = n.rx * 0.48 + Math.sin(t * 0.0009 + i) * 16;
      const my = n.ry * 0.48 + Math.cos(t * 0.0008 + i) * 16;
      ctx.strokeStyle = n.kind === 'bugs' ? 'rgba(248,113,113,0.24)' : 'rgba(56,189,248,0.18)';
      ctx.lineWidth = (1.08 + n.energy * 1.55) * invZoom;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(mx, my, n.rx, n.ry);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([7 * invZoom, 9 * invZoom]);
      ctx.lineDashOffset = -(t * 0.016 + i * 5);
      ctx.strokeStyle = n.color;
      ctx.globalAlpha = 0.18 + n.energy * 0.38;
      ctx.lineWidth = (2.1 + n.energy * 1.3) * invZoom;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(mx, my, n.rx, n.ry);
      ctx.stroke();
      ctx.restore();

      const pT = (t * 0.00028 + i * 0.13) % 1;
      const inv = 1 - pT;
      const sx = 2 * inv * pT * mx + pT * pT * n.rx;
      const sy = 2 * inv * pT * my + pT * pT * n.ry;
      ctx.fillStyle = n.color;
      ctx.globalAlpha = 0.58 + n.energy * 0.42;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3 / Math.max(0.55, Math.min(1.2, zoom)), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Inter-cluster organic synaptic dendrites
    ctx.lineWidth = 0.8 * invZoom;
    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i];
      let links = 0;
      for (let j = i + 1; j < nodes.length && links < 3; j += 1) {
        const b = nodes[j];
        const d = Math.hypot(b.rx - a.rx, b.ry - a.ry);
        if (d < 152 && (a.kind === b.kind || d < 96)) {
          links += 1;
          ctx.strokeStyle = a.kind === 'bugs' && b.kind === 'bugs' ? 'rgba(248,113,113,0.18)' : 'rgba(125,211,252,0.15)';
          ctx.beginPath();
          ctx.moveTo(a.rx, a.ry);
          ctx.quadraticCurveTo(
            (a.rx + b.rx) * 0.5 + Math.sin(t * 0.001 + i) * 7,
            (a.ry + b.ry) * 0.5 + Math.cos(t * 0.001 + j) * 7,
            b.rx,
            b.ry
          );
          ctx.stroke();
        }
      }
    }

    // Touch sparks
    for (let i = neuralRt.sparks.length - 1; i >= 0; i -= 1) {
      const sp = neuralRt.sparks[i];
      sp.x += sp.vx * fs;
      sp.y += sp.vy * fs;
      sp.life -= 0.028 * fs;
      if (sp.life <= 0) {
        neuralRt.sparks.splice(i, 1);
        continue;
      }
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = sp.life;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.2 * invZoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (let i = neuralRt.shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = neuralRt.shockwaves[i];
      sw.r += 3.8 * fs;
      sw.alpha *= Math.pow(0.945, fs);
      if (sw.r >= sw.maxR || sw.alpha <= 0.02) {
        neuralRt.shockwaves.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = sw.alpha;
      ctx.lineWidth = 2.2 * invZoom;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (let i = neuralRt.pulses.length - 1; i >= 0; i -= 1) {
      const p = neuralRt.pulses[i];
      p.t += p.spd * fs;
      if (p.t >= 1) {
        neuralRt.pulses.splice(i, 1);
        continue;
      }
      const px = p.ax + (p.bx - p.ax) * p.t;
      const py = p.ay + (p.by - p.ay) * p.t;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 1 - p.t * 0.65;
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Living organic neuron somas + capture native screen coordinates for crisp typography
    for (const n of nodes) {
      const selected = n.id === neuralRt.selectedId;
      const breath = 1 + Math.sin(t * 0.0022 + n.phase) * 0.1 + n.energy * 0.48 + (selected ? 0.32 : 0);
      const nr = n.radius * breath;
      n.sx = ox + n.rx * zoom;
      n.sy = oy + n.ry * zoom;
      n.scrR = nr * zoom;

      const halo = ctx.createRadialGradient(n.rx, n.ry, 1, n.rx, n.ry, nr * 2.8);
      halo.addColorStop(0, n.color);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = selected ? 0.65 : 0.28 + n.energy * 0.38;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(n.rx, n.ry, nr * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = n.color;
      ctx.globalAlpha = 0.48 + n.energy * 0.36;
      ctx.lineWidth = 0.9 * invZoom;
      for (let d = 0; d < 4; d += 1) {
        const da = n.phase + (d * Math.PI) / 2 + Math.sin(t * 0.001 + d) * 0.25;
        ctx.beginPath();
        ctx.moveTo(n.rx + Math.cos(da) * nr * 0.9, n.ry + Math.sin(da) * nr * 0.9);
        ctx.lineTo(n.rx + Math.cos(da) * (nr + 5.5 + n.energy * 4), n.ry + Math.sin(da) * (nr + 5.5 + n.energy * 4));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      traceLivingSoma(ctx, n.rx, n.ry, nr, t, n.phase);
      const somaGrad = ctx.createRadialGradient(n.rx - nr * 0.28, n.ry - nr * 0.28, 1, n.rx, n.ry, nr * 1.1);
      somaGrad.addColorStop(0, '#ffffff');
      somaGrad.addColorStop(0.28, n.color);
      somaGrad.addColorStop(1, 'rgba(4, 15, 36, 0.92)');
      ctx.fillStyle = somaGrad;
      ctx.fill();
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 1.1 * invZoom;
      ctx.stroke();

      if (selected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.1 * invZoom;
        ctx.beginPath();
        ctx.arc(n.rx, n.ry, nr + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Living central NERVIY Core soma
    const coreBreath = 33 + Math.sin(t * 0.0022) * 2.5;
    const coreHalo = ctx.createRadialGradient(0, 0, 12, 0, 0, coreBreath * 2.4);
    coreHalo.addColorStop(0, 'rgba(56, 189, 248, 0.58)');
    coreHalo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = coreHalo;
    ctx.beginPath();
    ctx.arc(0, 0, coreBreath * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(t * 0.00055);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, coreBreath + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    traceLivingSoma(ctx, 0, 0, coreBreath, t, 0.4);
    const coreBody = ctx.createRadialGradient(-9, -10, 4, 0, 0, coreBreath);
    coreBody.addColorStop(0, '#38bdf8');
    coreBody.addColorStop(0.5, '#0a294d');
    coreBody.addColorStop(1, '#041226');
    ctx.fillStyle = coreBody;
    ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    // SCREEN-SPACE 1:1 DPR CRISP TYPOGRAPHY & TOUCH RETICLE (razor-sharp at ANY zoom 0.24x..2.6x!)
    if (neuralRt.pointerScreen) {
      const ps = neuralRt.pointerScreen;
      const retG = ctx.createRadialGradient(ps.x, ps.y, 2, ps.x, ps.y, 44);
      retG.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      retG.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = retG;
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp central badge in 1:1 DPR screen space
    const coreScrR = coreBreath * zoom;
    const badgeY = coreScrR < 22 ? oy + Math.max(20, coreScrR + 14) : oy;
    if (coreScrR < 22) {
      ctx.fillStyle = 'rgba(4, 14, 30, 0.92)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(ox - 48, badgeY - 14, 96, 28, 7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NERVIY', ox, badgeY - 5.5);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`${nodes.length} nós`, ox, badgeY + 6.5);

    // Prioritize selected, hovered/energized, and bug nodes; skip physical label plate overlaps so letters never collide
    const ordered = nodes
      .filter((n) => n.sx >= -60 && n.sx <= w + 60 && n.sy >= -40 && n.sy <= h + 40)
      .sort((a, b) => {
        const scoreA = (a.id === neuralRt.selectedId ? 100 : 0) + (a.energy * 20) + (a.kind === 'bugs' ? 8 : 0);
        const scoreB = (b.id === neuralRt.selectedId ? 100 : 0) + (b.energy * 20) + (b.kind === 'bugs' ? 8 : 0);
        return scoreB - scoreA;
      });

    const placedBoxes = [
      { x: ox - 52, y: badgeY - 18, w: 104, h: 36 },
    ];
    ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const n of ordered) {
      const selected = n.id === neuralRt.selectedId;
      const rawTxt = String(n.text || n.label || '').trim();
      const shortTxt = rawTxt.length > 22 ? `${rawTxt.slice(0, 21)}…` : rawTxt;
      const textW = Math.min(168, ctx.measureText(shortTxt).width + 14);
      const boxH = 20;
      const bx = Math.round(n.sx - textW / 2);
      const by = Math.round(n.sy + Math.max(7, n.scrR) + 5);

      if (bx < 4 || bx + textW > w - 4 || by < 4 || by + boxH > h - 34) continue;
      if (!selected && placedBoxes.some((b) => !(bx + textW + 4 < b.x || bx > b.x + b.w + 4 || by + boxH + 3 < b.y || by > b.y + b.h + 3))) {
        continue;
      }
      placedBoxes.push({ x: bx, y: by, w: textW, h: boxH });

      ctx.fillStyle = selected ? 'rgba(14, 48, 86, 0.96)' : 'rgba(5, 13, 28, 0.9)';
      ctx.strokeStyle = selected ? '#ffffff' : (n.kind === 'bugs' ? 'rgba(248, 113, 113, 0.7)' : 'rgba(125, 211, 252, 0.42)');
      ctx.lineWidth = selected ? 1.4 : 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, textW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = selected ? '#ffffff' : (n.kind === 'bugs' ? '#fecaca' : '#f1f5f9');
      ctx.font = `${selected ? '700' : '600'} 11px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillText(shortTxt, Math.round(n.sx), Math.round(by + boxH / 2));
    }
  }

  let activeBrainFilter = 'all';

  function mountNeuralCore(container, api) {
    if (!container) return;
    stopNeuralLoop();
    injectNeuralStyles();
    const state = (api && typeof api.getState === 'function' ? api.getState() : (api && typeof api.state === 'object' ? api.state : {})) || {};
    const agents = Object.values((root.OrionCore && root.OrionCore.AGENTS) || {});
    const health = state.health || {};
    const providers = health.providers || {};

    if (Array.isArray(state.errorLogs) && state.errorLogs.length > 0 && root.NerviyBugAgent?.syncSystemErrors) {
      root.NerviyBugAgent.syncSystemErrors(state.errorLogs);
    }

    const metrics = computePrecisionMetrics(state);
    const specialists = agents.filter((a) => !['orion-core', 'nexus-prime'].includes(a.id));
    const swarmHeight = Math.max(300, specialists.length * 46 + 44);
    const centerY = Math.round(swarmHeight / 2);

    const swarmNodes = specialists.map((ag, idx) => {
      const y = 32 + idx * 46;
      return `
        <path class="swarm-flow-line" d="M 190 ${centerY} C 245 ${centerY}, 250 ${y}, 305 ${y}" fill="none" stroke="rgba(42,200,255,0.48)" stroke-width="1.45" />
        <path class="swarm-flow-line" d="M 419 ${y} C 438 ${y}, 442 ${centerY}, 458 ${centerY}" fill="none" stroke="rgba(52,211,153,0.4)" stroke-width="1.3" />
        <g class="neural-node" data-pick-neural-agent="${esc(ag.id)}" data-agent-desc="${esc(ag.role || ag.name)}" style="cursor:pointer">
          <rect x="302" y="${y - 17}" width="118" height="34" rx="9" fill="#071930" stroke="${esc(ag.color || '#2ac8ff')}" stroke-width="1.6" />
          <text x="361" y="${y + 4}" text-anchor="middle" fill="#f1f5f9" font-size="10" font-weight="700" font-family="monospace">${esc(ag.name.slice(0, 14))}</text>
        </g>
      `;
    }).join('');

    const brainItems = collectBrainItems(state, activeBrainFilter);
    layoutNeuralNodes(brainItems);
    neuralRt.activeContainer = container;
    neuralRt.cam.autoFit = true;

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">NERVIY CORE · REDE NEURAL VIVA &amp; PRECISÃO REAL</p>
          <h1>Rede Neural &amp; Precisão Real</h1>
          <p class="module-sub">Orquestração interativa dos ${agents.length} agentes, matriz 60fps sensível ao toque, radar de habilidades NERVIY e constelação viva com ${brainItems.length} itens reais.</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" data-nav="central" type="button">← Voltar</button>
        </div>
      </div>

      <div class="split-2" style="margin-bottom:14px">
        <section class="holo-panel nn-panel-reactive">
          <h3>Grafo de Orquestração Multiagente</h3>
          <p class="panel-note">Toque ou arraste sobre qualquer especialista para inspecionar e iniciar uma conversa com ele.</p>
          <div class="nn-swarm-wrap">
            <svg viewBox="0 0 540 ${swarmHeight}" class="neural-svg" role="img" aria-label="Grafo de orquestração multiagente NERVIY-NERO">
              <line class="swarm-flow-line" x1="92" y1="${centerY}" x2="122" y2="${centerY}" stroke="rgba(42,200,255,0.68)" stroke-width="1.9" />
              <g class="neural-node" data-pick-neural-agent="nexus-prime" data-agent-desc="NEXUS PRIME · Entrada e Visão OLHO" style="cursor:pointer">
                <rect x="14" y="${centerY - 23}" width="78" height="46" rx="10" fill="#071930" stroke="#38bdf8" stroke-width="1.7" />
                <text x="53" y="${centerY - 3}" text-anchor="middle" fill="#f1f5f9" font-size="9.5" font-weight="700" font-family="monospace">MISSÃO</text>
                <text x="53" y="${centerY + 11}" text-anchor="middle" fill="#93c5fd" font-size="8.5" font-family="monospace">Input/OLHO</text>
              </g>
              <g class="neural-node" data-pick-neural-agent="orion-core" data-agent-desc="ORION CORE · Orquestrador Central" style="cursor:pointer">
                <rect x="122" y="${centerY - 29}" width="68" height="58" rx="11" fill="#0d3559" stroke="#82e4ff" stroke-width="2" />
                <text x="156" y="${centerY - 3}" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="700" font-family="monospace">ORION</text>
                <text x="156" y="${centerY + 11}" text-anchor="middle" fill="#82e4ff" font-size="8.5" font-family="monospace">CORE</text>
              </g>
              ${swarmNodes}
              <g>
                <rect x="458" y="${centerY - 23}" width="70" height="46" rx="10" fill="#09292b" stroke="#34d399" stroke-width="1.6" />
                <text x="493" y="${centerY - 2}" text-anchor="middle" fill="#f1f5f9" font-size="9.5" font-weight="700" font-family="monospace">VERIFY</text>
                <text x="493" y="${centerY + 11}" text-anchor="middle" fill="#34d399" font-size="8.5" font-family="monospace">Output</text>
              </g>
            </svg>
          </div>
          <div class="nn-swarm-touch-bar" id="nnSwarmTouchBar">
            <span>Toque em um nó para abrir o especialista correspondente</span>
            <strong style="color:#38bdf8;">${agents.length} agentes</strong>
          </div>
        </section>

        <section class="holo-panel nn-panel-reactive">
          <h3>Precisão Matricial Real &amp; Telemetria</h3>
          <div class="neural-precision-grid">
            <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
              <div class="nn-matrix-canvas-wrap" id="nnPrecisionWrap">
                <canvas id="nnPrecisionCanvas" class="nn-matrix-canvas" aria-label="Medidor matricial holográfico de precisão real"></canvas>
              </div>
              <div class="dot-precision-legend">
                <span>Checks: <b>${metrics.doneSteps + metrics.checks}</b></span>
                <span>Pendentes: <b>${metrics.pending}</b></span>
                <span style="color:${metrics.errors > 0 ? '#fecaca' : 'inherit'}">Erros: <b>${metrics.errors}</b>${metrics.uniqueErrors > 0 ? ` (${metrics.uniqueErrors} únicos)` : ''}</span>
              </div>
              ${metrics.errors > 0 ? `<button class="nn-err-action-btn" id="nnFixRealErrorsBtn" type="button">🛠 ${metrics.errors} alerta(s)/erro(s) · Enviar e Executar no NERVIY</button>` : ''}
            </div>
            <div class="check-list compact" style="flex:1;min-width:210px">
              <div class="check-row"><span>Motor NERVIY Servion</span><strong class="tone-ok">Nativo Core v2 (Treinável)</strong></div>
              <div class="check-row"><span>Cofre Chat Geral</span><strong class="${providers.openai ? 'tone-ok' : 'tone-cyan'}">${providers.openai ? esc((providers.active || 'OpenAI').toUpperCase()) : 'Motor Neural Local'}</strong></div>
              <div class="check-row"><span>Web Grounding</span><strong class="${health.webSearchAvailable ? 'tone-ok' : 'tone-muted'}">${health.webSearchAvailable ? 'Disponível' : 'Indisponível'}</strong></div>
              <div class="check-row"><span>Última Latência IA</span><strong class="tabular-nums">${state.lastApiLatencyMs ? `${state.lastApiLatencyMs} ms` : 'Aguardando'}</strong></div>
              <div class="check-row"><span>Latência HTTP Ping</span><strong class="tabular-nums">${state.serverPingMs ? `${state.serverPingMs} ms` : '—'}</strong></div>
              <div class="nn-telemetry-wrap">
                <div class="nn-telemetry-head">
                  <span>Telemetria Matricial &amp; Fluxo Sináptico</span>
                  <span>TOQUE / 60 FPS</span>
                </div>
                <canvas id="nnTelemetryCanvas" class="nn-telemetry-canvas" aria-label="Gráfico em tempo real de telemetria e erros"></canvas>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div class="nn-charts-duo">
        <section class="holo-panel nn-panel-reactive">
          <h3>Radar Cognitivo NERVIY (6 Habilidades)</h3>
          <p class="panel-note">Toque nos vértices do radar para inspecionar o XP aprendido em tempo real pelo modelo próprio NERVIY.</p>
          <div class="nn-chart-box" id="nnSkillRadarWrap">
            <canvas id="nnSkillRadarCanvas" class="nn-chart-canvas" aria-label="Gráfico radar das habilidades treinadas do NERVIY"></canvas>
          </div>
        </section>
        <section class="holo-panel nn-panel-reactive">
          <h3>Curva de Treinamento Nativo &amp; Bugs</h3>
          <p class="panel-note">Arraste o dedo no gráfico para ler Acc/Loss por época e o impacto dos bugs resolvidos.</p>
          <div class="nn-chart-box" id="nnTrainingCurveWrap">
            <canvas id="nnTrainingCurveCanvas" class="nn-chart-canvas" aria-label="Gráfico de treinamento nativo e severidade de bugs"></canvas>
          </div>
        </section>
      </div>

      <section class="holo-panel">
        <div class="panel-head-row">
          <div>
            <h3>Second Brain · Rede Neural Viva (Auto-Expansível)</h3>
            <p class="panel-note" style="margin-top:2px;">Arraste com o dedo para navegar, dê zoom para explorar todos os nós e toque em qualquer neurônio — textos permanecem nítidos em qualquer zoom.</p>
          </div>
        </div>
        <div class="brain-toolbar" role="tablist" aria-label="Filtros Second Brain">
          ${[
            ['all', 'Todos'],
            ['memory', 'Memórias'],
            ['projects', 'Projetos'],
            ['missions', 'Missões'],
            ['cards', 'Cards'],
            ['references', 'Refs'],
            ['lessons', 'Lições'],
            ['bugs', 'Bugs'],
          ].map(([k, lbl]) => `<button class="seg-tab ${activeBrainFilter === k ? 'active' : ''}" data-brain-filter="${k}" type="button">${lbl}</button>`).join('')}
        </div>
        <div class="nn-live-stage" id="secondBrainStage" style="height:clamp(${Math.min(540, 400 + Math.round(brainItems.length * 2.4))}px, 60vh, ${Math.min(720, 540 + brainItems.length * 3)}px);">
          <canvas id="secondBrainCanvas" class="nn-live-canvas"></canvas>
          <div class="nn-hud-controls">
            <button class="nn-hud-btn" id="nnZoomInBtn" type="button" title="Aproximar" aria-label="Aproximar">+</button>
            <button class="nn-hud-btn" id="nnZoomOutBtn" type="button" title="Afastar" aria-label="Afastar">−</button>
            <button class="nn-hud-btn" id="nnFitBtn" type="button" title="Centralizar toda a rede" aria-label="Centralizar">⌖</button>
          </div>
          <div class="nn-hud-stats" id="nnHudStats">${brainItems.length} nós vivos · texto nítido 1:1</div>
        </div>
        <div class="brain-inspector" id="secondBrainInspector">
          <span class="tone-muted">Toque em qualquer neurônio da rede para disparar o pulso sináptico e abrir seu módulo.</span>
        </div>
      </section>
    `;

    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');
    const touchBar = container.querySelector('#nnSwarmTouchBar');
    container.querySelectorAll('[data-pick-neural-agent]').forEach((el) => {
      el.addEventListener('pointerenter', () => {
        el.classList.add('is-touched');
        if (touchBar) touchBar.innerHTML = `<span>${esc(el.dataset.agentDesc || el.dataset.pickNeuralAgent)}</span><strong style="color:#38bdf8;">Toque para abrir →</strong>`;
      });
      el.addEventListener('pointerleave', () => el.classList.remove('is-touched'));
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

    const fixErrBtn = container.querySelector('#nnFixRealErrorsBtn');
    if (fixErrBtn) {
      fixErrBtn.onclick = () => {
        const logs = api.getState()?.errorLogs || [];
        if (root.NerviyBugAgent?.syncSystemErrors) {
          root.NerviyBugAgent.syncSystemErrors(logs);
        }
        let batchPrompt = root.NerviyBugAgent?.buildBatchFixPrompt?.(35) || '';
        if (!batchPrompt && logs.length > 0) {
          const sample = logs.slice(0, 12).map((l, i) => `${i + 1}. ${String(l?.message || l || 'Erro')}`).join('\n');
          batchPrompt = `Audite e proponha um plano de correção priorizado para os ${logs.length} erro(s) real(is) registrados nos logs do NERVIY-NERO:\n\n${sample}`;
        }
        if (root.NexusServionUi?.openWithPrompt) {
          root.NexusServionUi.openWithPrompt(batchPrompt, { openDrawer: false, autoSend: Boolean(batchPrompt) });
        } else {
          api.toast?.('Erros sincronizados no Agente de Bugs! Abra o NEXUS SERVION para corrigir.');
        }
      };
    }

    const brainCanvas = container.querySelector('#secondBrainCanvas');
    const brainStage = container.querySelector('#secondBrainStage');
    const precisionCanvas = container.querySelector('#nnPrecisionCanvas');
    const telemetryCanvas = container.querySelector('#nnTelemetryCanvas');
    const skillRadarCanvas = container.querySelector('#nnSkillRadarCanvas');
    const trainingCurveCanvas = container.querySelector('#nnTrainingCurveCanvas');
    const inspector = container.querySelector('#secondBrainInspector');
    const hudStats = container.querySelector('#nnHudStats');

    // Touch-reactive bindings for interactive charts
    if (precisionCanvas) {
      const modes = [null, 'errors', 'checks', 'pending'];
      let modeIdx = 0;
      precisionCanvas.addEventListener('pointerdown', () => {
        modeIdx = (modeIdx + 1) % modes.length;
        neuralRt.precisionFocus = modes[modeIdx];
      });
    }
    if (telemetryCanvas) {
      const setTel = (e) => {
        const r = telemetryCanvas.getBoundingClientRect();
        neuralRt.telemetryPointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      telemetryCanvas.addEventListener('pointerdown', setTel);
      telemetryCanvas.addEventListener('pointermove', setTel);
      telemetryCanvas.addEventListener('pointerleave', () => { neuralRt.telemetryPointer = null; });
    }
    if (skillRadarCanvas) {
      const setRad = (e) => {
        const r = skillRadarCanvas.getBoundingClientRect();
        neuralRt.radarPointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      skillRadarCanvas.addEventListener('pointerdown', setRad);
      skillRadarCanvas.addEventListener('pointermove', setRad);
      skillRadarCanvas.addEventListener('pointerleave', () => { neuralRt.radarPointer = null; });
    }
    if (trainingCurveCanvas) {
      const setCur = (e) => {
        const r = trainingCurveCanvas.getBoundingClientRect();
        neuralRt.curvePointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      trainingCurveCanvas.addEventListener('pointerdown', setCur);
      trainingCurveCanvas.addEventListener('pointermove', setCur);
      trainingCurveCanvas.addEventListener('pointerleave', () => { neuralRt.curvePointer = null; });
    }

    const refreshLiveGrowth = () => {
      if (!container.isConnected || container.hidden) return;
      const latestState = api.getState();
      const nextItems = collectBrainItems(latestState, activeBrainFilter);
      if (nextItems.length !== neuralRt.nodes.length) {
        layoutNeuralNodes(nextItems);
        if (brainStage) {
          brainStage.style.height = `clamp(${Math.min(540, 400 + Math.round(nextItems.length * 2.4))}px, 60vh, ${Math.min(720, 540 + nextItems.length * 3)}px)`;
        }
        if (hudStats) hudStats.textContent = `${nextItems.length} nós vivos · expandido automaticamente`;
        if (neuralRt.cam.autoFit) fitNeuralCamera(brainCanvas);
        const newest = neuralRt.nodes[neuralRt.nodes.length - 1];
        fireSynapticRipple(newest || null);
      }
    };

    const onTelemetryEvt = (ev) => {
      const ms = Number(ev?.detail?.latencyMs || 0);
      if (ms > 0) {
        neuralRt.latencyHistory.push(ms);
        if (neuralRt.latencyHistory.length > 18) neuralRt.latencyHistory.shift();
      }
    };

    root.addEventListener('nerviy:servion-updated', refreshLiveGrowth);
    root.addEventListener('nerviy:bug-agent-update', refreshLiveGrowth);
    root.addEventListener('nerviy:errors-updated', refreshLiveGrowth);
    root.addEventListener('nerviy:servion-telemetry', onTelemetryEvt);
    neuralRt.cleanupListeners = () => {
      root.removeEventListener('nerviy:servion-updated', refreshLiveGrowth);
      root.removeEventListener('nerviy:bug-agent-update', refreshLiveGrowth);
      root.removeEventListener('nerviy:errors-updated', refreshLiveGrowth);
      root.removeEventListener('nerviy:servion-telemetry', onTelemetryEvt);
    };

    const showInspector = (node) => {
      if (!inspector || !node) return;
      inspector.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="badge-chip" style="border-color:${esc(node.color)}">${esc(node.label)}</span>
          <strong>${esc(node.text)}</strong>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${node.fixPrompt ? `<button class="primary-btn btn-xs" id="brainFixBugBtn" type="button">Corrigir e Treinar NERVIY</button>` : ''}
          <button class="secondary-btn btn-xs" id="brainOpenModuleBtn" type="button">Abrir Módulo →</button>
        </div>
      `;
      inspector.querySelector('#brainOpenModuleBtn').onclick = () => {
        if (node.nav === 'servion' && root.NexusServionUi?.open) root.NexusServionUi.open();
        else api.navigate(node.nav);
      };
      const fBtn = inspector.querySelector('#brainFixBugBtn');
      if (fBtn) {
        fBtn.onclick = () => {
          if (root.NexusServionUi?.openWithPrompt) {
            root.NexusServionUi.openWithPrompt(node.fixPrompt, { openDrawer: false, autoSend: true });
          }
        };
      }
    };

    const toWorldCoords = (clientX, clientY) => {
      const rect = brainCanvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - rect.width * 0.5 - neuralRt.cam.x) / neuralRt.cam.zoom,
        y: (clientY - rect.top - rect.height * 0.5 - neuralRt.cam.y) / neuralRt.cam.zoom,
      };
    };

    const toScreenCoords = (clientX, clientY) => {
      const rect = brainCanvas.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const pickNodeAt = (clientX, clientY) => {
      const { x: lx, y: ly } = toWorldCoords(clientX, clientY);
      if (Math.hypot(lx, ly) <= 40) {
        neuralRt.selectedId = null;
        fireSynapticRipple(null);
        return;
      }
      let best = null;
      let bestDist = 30 / Math.max(0.42, neuralRt.cam.zoom);
      for (const n of neuralRt.nodes) {
        const d = Math.hypot(lx - (n.rx ?? n.x), ly - (n.ry ?? n.y));
        if (d < bestDist) {
          bestDist = d;
          best = n;
        }
      }
      if (best) {
        neuralRt.selectedId = best.id;
        fireSynapticRipple(best);
        showInspector(best);
      } else {
        fireSynapticRipple(null, { x: lx, y: ly });
      }
    };

    if (brainCanvas) {
      brainCanvas.addEventListener('pointerdown', (e) => {
        neuralRt.dragging = true;
        neuralRt.dragMoved = false;
        neuralRt.lastPt = { x: e.clientX, y: e.clientY };
        neuralRt.pointerWorld = toWorldCoords(e.clientX, e.clientY);
        neuralRt.pointerScreen = toScreenCoords(e.clientX, e.clientY);
        brainCanvas.setPointerCapture?.(e.pointerId);
      });
      brainCanvas.addEventListener('pointermove', (e) => {
        neuralRt.pointerWorld = toWorldCoords(e.clientX, e.clientY);
        neuralRt.pointerScreen = toScreenCoords(e.clientX, e.clientY);
        if (!neuralRt.dragging) return;
        const dx = e.clientX - neuralRt.lastPt.x;
        const dy = e.clientY - neuralRt.lastPt.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) neuralRt.dragMoved = true;
        neuralRt.cam.autoFit = false;
        neuralRt.cam.x += dx;
        neuralRt.cam.y += dy;
        neuralRt.lastPt = { x: e.clientX, y: e.clientY };
      });
      brainCanvas.addEventListener('pointerleave', () => {
        neuralRt.pointerWorld = null;
        neuralRt.pointerScreen = null;
      });
      brainCanvas.addEventListener('pointerup', (e) => {
        if (!neuralRt.dragMoved) pickNodeAt(e.clientX, e.clientY);
        neuralRt.dragging = false;
      });
      brainCanvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        neuralRt.cam.autoFit = false;
        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        neuralRt.cam.targetZoom = Math.max(0.24, Math.min(2.6, neuralRt.cam.targetZoom * factor));
      }, { passive: false });
      brainCanvas.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (neuralRt.pinchDist > 0) {
            neuralRt.cam.autoFit = false;
            const scale = dist / neuralRt.pinchDist;
            neuralRt.cam.targetZoom = Math.max(0.24, Math.min(2.6, neuralRt.cam.targetZoom * scale));
          }
          neuralRt.pinchDist = dist;
        }
      }, { passive: false });
      brainCanvas.addEventListener('touchend', () => { neuralRt.pinchDist = 0; });
      fitNeuralCamera(brainCanvas);
    }

    container.querySelector('#nnZoomInBtn')?.addEventListener('click', () => {
      neuralRt.cam.autoFit = false;
      neuralRt.cam.targetZoom = Math.min(2.6, neuralRt.cam.targetZoom * 1.28);
    });
    container.querySelector('#nnZoomOutBtn')?.addEventListener('click', () => {
      neuralRt.cam.autoFit = false;
      neuralRt.cam.targetZoom = Math.max(0.24, neuralRt.cam.targetZoom / 1.28);
    });
    container.querySelector('#nnFitBtn')?.addEventListener('click', () => {
      neuralRt.cam.autoFit = true;
      fitNeuralCamera(brainCanvas);
      fireSynapticRipple(null);
    });

    neuralRt.lastTs = 0;
    const tick = (t) => {
      if (!container.isConnected || container.hidden) {
        stopNeuralLoop();
        return;
      }
      if (document.hidden || document.body.classList.contains('nerviy-focus-active')) {
        neuralRt.lastTs = t;
        neuralRt.rafTimer = setTimeout(() => {
          neuralRt.rafTimer = null;
          neuralRt.rafId = requestAnimationFrame(tick);
        }, 250);
        return;
      }
      const f0 = performance.now();
      const dt = neuralRt.lastTs ? Math.min(48, Math.max(4, t - neuralRt.lastTs)) : 16.666;
      neuralRt.lastTs = t;
      const liveState = (api && typeof api.getState === 'function' ? api.getState() : (api && typeof api.state === 'object' ? api.state : {})) || {};
      const liveMetrics = computePrecisionMetrics(liveState);
      drawMatrixCanvas(precisionCanvas, liveMetrics, t);
      drawTelemetryChartCanvas(telemetryCanvas, liveMetrics, liveState, t);
      drawSkillRadarCanvas(skillRadarCanvas, t);
      drawTrainingCurveCanvas(trainingCurveCanvas, liveMetrics, t);
      drawNeuralBrainCanvas(brainCanvas, t, dt);
      const elapsed = performance.now() - f0;
      if (elapsed > 22) {
        neuralRt.rafTimer = setTimeout(() => {
          neuralRt.rafTimer = null;
          if (container.isConnected && !container.hidden) {
            neuralRt.rafId = requestAnimationFrame(tick);
          }
        }, 40);
      } else {
        neuralRt.rafId = requestAnimationFrame(tick);
      }
    };
    neuralRt.rafId = requestAnimationFrame(tick);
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
