(function (root) {
  'use strict';

  const STORAGE_KEY = 'nexus_ai_avatars_v1';

  let modalEl = null;
  let canvasEl = null;
  let ctx = null;
  let activeImg = null;
  let activeResolve = null;
  let cropState = {
    zoom: 1,
    panX: 0,
    panY: 0,
    shape: 'circle',
    bgColor: '#02050b',
    paddingPct: 0,
    outputSize: 224,
    mime: 'image/webp',
    quality: 0.86,
    dragging: false,
    lastX: 0,
    lastY: 0,
  };

  function readLocalAiAvatars() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeLocalAiAvatars(map) {
    try {
      const clean = {};
      if (map && typeof map === 'object') {
        for (const [k, v] of Object.entries(map)) {
          if (typeof v === 'string' && v.trim()) {
            clean[String(k).slice(0, 40)] = v.trim();
          }
        }
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return clean;
    } catch {
      return map || {};
    }
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    const wrap = document.createElement('div');
    wrap.id = 'nexusMediaCropModal';
    wrap.className = 'modal-backdrop modal-critical';
    wrap.hidden = true;
    wrap.innerHTML = `
      <section class="modal-card modal-card-sm nexus-crop-card" role="dialog" aria-modal="true" aria-labelledby="nexusCropTitle">
        <div class="modal-head">
          <div>
            <p class="eyebrow" style="color:#38bdf8;">RECORTE E ENQUADRAMENTO</p>
            <h2 id="nexusCropTitle">Editar Foto</h2>
          </div>
          <button class="icon-btn-sm" id="nexusCropCloseBtn" type="button" aria-label="Fechar editor">×</button>
        </div>
        <div class="nexus-crop-stage-wrap">
          <canvas id="nexusCropCanvas" width="280" height="280"></canvas>
          <p class="nexus-crop-hint">Arraste a foto para enquadrar · use o zoom abaixo</p>
        </div>
        <div class="nexus-crop-controls">
          <label class="nexus-crop-slider-row">
            <span>Zoom <b id="nexusCropZoomVal">100%</b></span>
            <input id="nexusCropZoom" type="range" min="1" max="3.2" step="0.02" value="1">
          </label>
          <div class="nexus-crop-shape-row" id="nexusCropShapeRow">
            <button type="button" class="secondary-btn btn-xs" data-crop-shape="squircle">Squircle</button>
            <button type="button" class="secondary-btn btn-xs" data-crop-shape="circle">Circular</button>
            <button type="button" class="secondary-btn btn-xs" data-crop-shape="rounded">Arredondado</button>
            <button type="button" class="secondary-btn btn-xs" data-crop-shape="full">Inteira</button>
          </div>
          <div class="nexus-crop-bg-row" id="nexusCropBgRow" hidden>
            <label>Fundo
              <input id="nexusCropBgColor" type="color" value="#02050b">
            </label>
            <label style="flex:1">Margem <b id="nexusCropPadVal">8%</b>
              <input id="nexusCropPad" type="range" min="0" max="26" step="1" value="8">
            </label>
          </div>
        </div>
        <div class="panel-actions" style="margin-top:12px;justify-content:flex-end;gap:8px;">
          <button class="secondary-btn btn-xs" id="nexusCropCancelBtn" type="button" style="min-height:42px;">Cancelar</button>
          <button class="primary-btn btn-xs" id="nexusCropConfirmBtn" type="button" style="min-height:42px;">Aplicar e Salvar</button>
        </div>
      </section>
    `;
    document.body.appendChild(wrap);
    modalEl = wrap;
    canvasEl = wrap.querySelector('#nexusCropCanvas');
    ctx = canvasEl.getContext('2d');

    const close = (result = null) => {
      modalEl.hidden = true;
      const fn = activeResolve;
      activeResolve = null;
      activeImg = null;
      if (fn) fn(result);
    };

    wrap.querySelector('#nexusCropCloseBtn').onclick = () => close(null);
    wrap.querySelector('#nexusCropCancelBtn').onclick = () => close(null);
    wrap.addEventListener('click', (ev) => {
      if (ev.target === wrap) close(null);
    });

    const zoomInput = wrap.querySelector('#nexusCropZoom');
    const zoomVal = wrap.querySelector('#nexusCropZoomVal');
    zoomInput.oninput = () => {
      cropState.zoom = Number(zoomInput.value) || 1;
      zoomVal.textContent = `${Math.round(cropState.zoom * 100)}%`;
      drawPreview();
    };

    const bgInput = wrap.querySelector('#nexusCropBgColor');
    bgInput.oninput = () => {
      cropState.bgColor = bgInput.value || '#02050b';
      drawPreview();
    };
    const padInput = wrap.querySelector('#nexusCropPad');
    const padVal = wrap.querySelector('#nexusCropPadVal');
    padInput.oninput = () => {
      cropState.paddingPct = Number(padInput.value) || 0;
      padVal.textContent = `${cropState.paddingPct}%`;
      drawPreview();
    };

    wrap.querySelectorAll('[data-crop-shape]').forEach((btn) => {
      btn.onclick = () => {
        cropState.shape = btn.dataset.cropShape || 'circle';
        syncShapeButtons();
        drawPreview();
      };
    });

    const startDrag = (clientX, clientY) => {
      cropState.dragging = true;
      cropState.lastX = clientX;
      cropState.lastY = clientY;
    };
    const moveDrag = (clientX, clientY) => {
      if (!cropState.dragging) return;
      const dx = clientX - cropState.lastX;
      const dy = clientY - cropState.lastY;
      cropState.lastX = clientX;
      cropState.lastY = clientY;
      cropState.panX = Math.max(-160, Math.min(160, cropState.panX + dx));
      cropState.panY = Math.max(-160, Math.min(160, cropState.panY + dy));
      drawPreview();
    };
    const endDrag = () => { cropState.dragging = false; };

    canvasEl.addEventListener('pointerdown', (e) => {
      canvasEl.setPointerCapture?.(e.pointerId);
      startDrag(e.clientX, e.clientY);
    });
    canvasEl.addEventListener('pointermove', (e) => moveDrag(e.clientX, e.clientY));
    canvasEl.addEventListener('pointerup', endDrag);
    canvasEl.addEventListener('pointercancel', endDrag);

    wrap.querySelector('#nexusCropConfirmBtn').onclick = () => {
      if (!activeImg) return close(null);
      const out = renderExportDataUrl();
      close({
        dataUrl: out,
        shape: cropState.shape,
        bgColor: cropState.bgColor,
        paddingPct: cropState.paddingPct,
      });
    };

    return modalEl;
  }

  function syncShapeButtons() {
    if (!modalEl) return;
    modalEl.querySelectorAll('[data-crop-shape]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.cropShape === cropState.shape);
    });
  }

  function traceMaskPath(targetCtx, size, shape) {
    targetCtx.beginPath();
    if (shape === 'circle') {
      targetCtx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    } else if (shape === 'squircle') {
      const r = size * 0.28;
      targetCtx.roundRect(0, 0, size, size, r);
    } else if (shape === 'rounded') {
      const r = size * 0.16;
      targetCtx.roundRect(0, 0, size, size, r);
    } else {
      targetCtx.rect(0, 0, size, size);
    }
    targetCtx.closePath();
  }

  function renderToCanvas(targetCanvas, img, opts) {
    const tctx = targetCanvas.getContext('2d');
    const size = targetCanvas.width;
    tctx.clearRect(0, 0, size, size);

    tctx.save();
    traceMaskPath(tctx, size, opts.shape);
    tctx.clip();

    if (opts.bgColor) {
      tctx.fillStyle = opts.bgColor;
      tctx.fillRect(0, 0, size, size);
    }

    const padPx = (Math.max(0, Math.min(30, opts.paddingPct || 0)) / 100) * size;
    const inner = size - padPx * 2;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const baseScale = Math.max(inner / iw, inner / ih);
    const drawScale = baseScale * (opts.zoom || 1);
    const dw = iw * drawScale;
    const dh = ih * drawScale;
    const previewRatio = size / 280;
    const ox = (size - dw) / 2 + (opts.panX || 0) * previewRatio;
    const oy = (size - dh) / 2 + (opts.panY || 0) * previewRatio;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, ox, oy, dw, dh);
    tctx.restore();
  }

  function drawPreview() {
    if (!ctx || !canvasEl || !activeImg) return;
    renderToCanvas(canvasEl, activeImg, cropState);
    // Subtle framing ring so user sees crop boundary clearly
    const s = canvasEl.width;
    ctx.save();
    traceMaskPath(ctx, s, cropState.shape);
    ctx.strokeStyle = 'rgba(125,211,252,0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function renderExportDataUrl() {
    const size = Math.max(96, Math.min(512, cropState.outputSize || 224));
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    renderToCanvas(off, activeImg, {
      ...cropState,
      // Export clean unmasked square when used as launcher source if requested, or masked for avatars
      shape: cropState.exportFullSquare ? 'full' : cropState.shape,
    });
    let out = off.toDataURL(cropState.mime || 'image/webp', cropState.quality || 0.85);
    if (out.length > 48000 && size > 160 && cropState.mime === 'image/webp') {
      out = off.toDataURL('image/webp', 0.68);
    }
    return out;
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Imagem inválida ou formato não suportado.'));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
      reader.readAsDataURL(file);
    });
  }

  async function openCropperForFile(file, options = {}) {
    if (!file) return null;
    const img = await loadImageFromFile(file);
    ensureModal();
    activeImg = img;
    cropState = {
      zoom: 1,
      panX: 0,
      panY: 0,
      shape: options.shape || 'circle',
      bgColor: options.bgColor || '#02050b',
      paddingPct: Number.isFinite(options.paddingPct) ? options.paddingPct : (options.mode === 'launcher' ? 8 : 0),
      outputSize: options.outputSize || (options.mode === 'launcher' ? 512 : 192),
      mime: options.mode === 'launcher' ? 'image/png' : 'image/webp',
      quality: options.mode === 'launcher' ? 0.94 : 0.82,
      exportFullSquare: options.mode === 'launcher',
      dragging: false,
      lastX: 0,
      lastY: 0,
    };
    const titleEl = modalEl.querySelector('#nexusCropTitle');
    if (titleEl) titleEl.textContent = options.title || 'Recortar Foto';
    modalEl.querySelector('#nexusCropZoom').value = '1';
    modalEl.querySelector('#nexusCropZoomVal').textContent = '100%';
    modalEl.querySelector('#nexusCropBgColor').value = cropState.bgColor;
    modalEl.querySelector('#nexusCropPad').value = String(cropState.paddingPct);
    modalEl.querySelector('#nexusCropPadVal').textContent = `${cropState.paddingPct}%`;
    modalEl.querySelector('#nexusCropShapeRow').hidden = options.hideShapes === true;
    modalEl.querySelector('#nexusCropBgRow').hidden = options.mode !== 'launcher';
    syncShapeButtons();
    drawPreview();
    modalEl.hidden = false;
    return new Promise((resolve) => {
      activeResolve = resolve;
    });
  }

  root.NexusMediaCropper = {
    STORAGE_KEY,
    readLocalAiAvatars,
    writeLocalAiAvatars,
    openCropperForFile,
  };
}(window));
