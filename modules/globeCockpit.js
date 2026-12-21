/* Cabine em 1ª pessoa do modo "Entrar no Globo": voo livre, Terra/Lua/estação e painel de avião. Módulo isolado. */
(() => {
  // id, nome, raio (u), [x,z], gravidade (g), cor, faixa, raio real (km), gasoso
  const BODIES = [
    ['sun', 'Sol', 900, [-4700, 7700], 6, '#fff6d0', '#ffc35a', 696340, 1],
    ['mercury', 'Mercúrio', 38, [-6200, -1200], 0.38, '#8f8a83', '#4f4b46', 2440],
    ['venus', 'Vênus', 95, [-3200, 900], 0.9, '#d9b272', '#f0d9a8', 6052, 1],
    ['earth', 'Terra', 100, [0, 0], 1, '#1d4f9e', '#2f6f47', 6371],
    ['moon', 'Lua', 27, [330, -250], 0.165, '#9b9ea5', '#5d6066', 1737],
    ['mars', 'Marte', 53, [2100, -900], 0.38, '#b55a36', '#6e2f1c', 3390],
    ['jupiter', 'Júpiter', 420, [5200, 1500], 2.53, '#d9bd9a', '#8c5f40', 69911, 1],
    ['saturn', 'Saturno', 360, [7800, -2400], 1.07, '#e3cd98', '#a88a55', 58232, 1],
    ['uranus', 'Urano', 190, [10200, 800], 0.89, '#9adfe8', '#6fbccd', 25362, 1],
    ['neptune', 'Netuno', 185, [12200, -1600], 1.14, '#3b66d6', '#6f97f0', 24622, 1],
  ];
  const G0 = 2; // gravidade na superfície da Terra, em u/s²
  const KMS = 0.5593; // km/s por u/s (mesma velocidade orbital real na órbita baixa)
  const FONT = '"B612 Mono", ui-monospace, monospace';
  let active = false;

  // ---------- desenho da cabine ----------
  const line = (c, x0, y0, x1, y1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  const dot = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); };
  const box = (c, x, y, w, h, r, fill, stroke) => {
    c.beginPath(); c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke(); }
  };
  const txt = (c, s, x, y, size, color = '#e8eef5', align = 'center') => {
    c.font = `700 ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
  };
  const screw = (c, x, y) => { dot(c, x, y, 3.2, '#111318'); dot(c, x - 0.6, y - 0.6, 2, '#8a919c'); c.fillStyle = '#2a2e35'; c.fillRect(x - 2, y - 0.5, 4, 1); };
  const grad = (c, y0, y1, a, b) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

  function layout(W, H) {
    const P = H > W * 1.05;
    const L = { W, H, P, oh: H * (P ? 0.09 : 0.1), gl: H * (P ? 0.54 : 0.57), pn: H * (P ? 0.645 : 0.7) };
    if (P) {
      const ped = H * 0.815;
      const h = ped - L.pn - 14;
      L.ped = ped;
      L.pfd = [10, L.pn + 9, W / 2 - 17, h];
      L.nd = [W / 2 + 7, L.pn + 9, W / 2 - 17, h];
      L.eng = [W * 0.39, ped + 10, W * 0.22, H - ped - 20];
      L.yoke = [W * 0.19, ped + (H - ped) * 0.55, Math.min(W * 0.15, (H - ped) * 0.4)];
      L.thr = [W * 0.65, ped + 10, W * 0.2, H - ped - 20];
      L.brk = [W * 0.87, ped + 10, W * 0.11, H - ped - 20];
    } else {
      const y = L.pn + 9;
      const h = H - L.pn - 18;
      const s = Math.min(h * 1.15, W * 0.185);
      L.pfd = [W * 0.165, y, s, h];
      L.nd = [W * 0.165 + s + 14, y, s, h];
      L.eng = [W * 0.165 + 2 * s + 28, y, s * 0.68, h];
      L.sb = [W * 0.75, y + h / 2, Math.min(W * 0.033, h * 0.22)];
      L.yoke = [W * 0.078, L.pn + h * 0.6, Math.min(W * 0.058, h * 0.42)];
      L.thr = [W * 0.805, y, W * 0.11, h];
      L.brk = [W * 0.93, y, W * 0.055, h];
    }
    return L;
  }

  // Estrutura fixa: para-brisa, teto, glareshield, painel
  function drawShell(c, L) {
    const { W, H, P, oh, gl, pn } = L;
    c.fillStyle = grad(c, oh, gl, '#2a2f37', '#515966');
    c.fillRect(0, 0, W, gl);
    const a = P ? 0.11 : 0.19;
    const b = P ? 0.055 : 0.13;
    const panes = [
      [[W * a, oh + 12], [W * 0.482, oh + 5], [W * 0.482, gl - 10], [W * b, gl - 22]],
      [[-20, oh + 30], [W * (a - 0.05), oh + 17], [W * (b - 0.042), gl - 40], [-20, gl - 50]],
    ];
    panes.push(...panes.map((p) => p.map(([x, y]) => [W - x, y])));
    const path = (p) => {
      c.beginPath(); c.moveTo((p[3][0] + p[0][0]) / 2, (p[3][1] + p[0][1]) / 2);
      for (let i = 0; i < 4; i++) c.arcTo(...p[i], ...p[(i + 1) % 4], 16);
      c.closePath();
    };
    c.lineJoin = 'round';
    for (const p of panes) {
      path(p);
      for (const [w, col] of [[24, '#171a1f'], [17, '#7b8491'], [13, '#3a404a'], [8, '#08090b']]) { c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    }
    c.globalCompositeOperation = 'destination-out';
    for (const p of panes) { path(p); c.fillStyle = '#000'; c.fill(); }
    c.globalCompositeOperation = 'source-over';
    for (const p of panes) {
      c.save(); path(p); c.clip();
      const g = c.createLinearGradient(p[0][0], p[0][1], p[2][0], p[2][1]);
      [[0.18, '00'], [0.28, '16'], [0.34, '00'], [0.4, '00'], [0.45, '0d'], [0.52, '00']].forEach(([s, al]) => g.addColorStop(s, `#cfe8ff${al}`));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      path(p); c.lineWidth = 9; c.strokeStyle = '#000000aa'; c.stroke();
      c.restore();
      const cx = p.reduce((s, q) => s + q[0], 0) / 4;
      const cy = p.reduce((s, q) => s + q[1], 0) / 4;
      p.forEach(([x0, y0], i) => {
        const [x1, y1] = p[(i + 1) % 4];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const n = Math.floor(len / 32);
        for (let k = 1; k < n; k++) {
          const x = x0 + ((x1 - x0) * k) / n;
          const y = y0 + ((y1 - y0) * k) / n;
          const nx = y1 - y0;
          const ny = x0 - x1;
          const s = Math.sign((x - cx) * nx + (y - cy) * ny) / len;
          screw(c, x + nx * s * 10, y + ny * s * 10);
        }
      });
    }
    c.lineCap = 'round';
    for (const s of [-1, 1]) { // limpadores de para-brisa
      const bx = W / 2 + s * W * 0.05;
      const ex = W / 2 + s * W * (P ? 0.34 : 0.22);
      const ey = gl - (gl - oh) * 0.13;
      c.strokeStyle = '#0b0c0f'; c.lineWidth = 4; line(c, bx, gl - 8, ex, ey); line(c, bx + s * 10, gl - 8, ex, ey);
      c.lineWidth = 7; line(c, ex - s * W * 0.13, ey + 9, ex + s * W * 0.04, ey - 4);
      dot(c, bx, gl - 10, 6, '#2b2f36');
    }
    // painel superior com chaves
    c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, oh - 8); c.quadraticCurveTo(W / 2, oh + 10, 0, oh - 8); c.closePath();
    c.fillStyle = grad(c, 0, oh, '#1b1f26', '#414855'); c.fill(); c.lineWidth = 3; c.strokeStyle = '#0b0d10'; c.stroke();
    const names = ['ELÉTRICO', 'COMBUST.', 'HIDRÁUL.', 'AR / O2', 'LUZES'];
    const sw = W / names.length;
    const ph = oh - 13;
    names.forEach((n, i) => {
      box(c, i * sw + 3, 4, sw - 6, ph, 4, '#333a45', '#0e1013');
      screw(c, i * sw + 9, 10); screw(c, i * sw + sw - 9, 10);
      txt(c, n, i * sw + sw / 2, 12, Math.min(9, sw / 11), '#dfe5ec');
      for (let k = 0; k < 3; k++) {
        const x = i * sw + sw * (0.25 + k * 0.25);
        const y = 4 + ph * 0.7;
        const up = (i * 7 + k * 3) % 4 ? -1 : 1;
        dot(c, x, 4 + ph * 0.4, 2.3, (i + k) % 5 === 0 ? '#ffb020' : '#39ff88');
        dot(c, x, y, 6.5, '#0e1013'); dot(c, x, y, 4.5, '#8d95a1');
        c.strokeStyle = '#eef1f5'; c.lineWidth = 3.5; line(c, x, y, x, y + up * 9);
      }
    });
    // glareshield + piloto automático
    c.beginPath(); c.moveTo(0, gl - 5); c.quadraticCurveTo(W / 2, gl - 24, W, gl - 5); c.lineTo(W, pn); c.lineTo(0, pn); c.closePath();
    c.fillStyle = grad(c, gl - 18, pn, '#2a2e35', '#0b0c0f'); c.fill(); c.strokeStyle = '#626a76'; c.lineWidth = 2; c.stroke();
    box(c, 6, gl - 3, W - 12, 39, 6, grad(c, gl - 3, gl + 36, '#565e6a', '#383e48'), '#111318');
    screw(c, 11, gl + 2); screw(c, W - 11, gl + 2);
    // painel principal
    c.fillStyle = grad(c, pn, H, '#4b5360', '#23272e'); c.fillRect(0, pn, W, H - pn);
    c.fillStyle = '#0b0d10'; c.fillRect(0, pn, W, 3);
    if (P) { c.fillRect(0, L.ped, W, 3); c.fillStyle = '#1b1e24'; c.fillRect(W * 0.62, L.ped + 3, W * 0.38, H); }
    for (const [x, y, w, h] of [L.pfd, L.nd, L.eng]) {
      box(c, x - 5, y - 5, w + 10, h + 10, 9, '#121418', '#7b8491');
      screw(c, x - 1, y - 1); screw(c, x + w + 1, y + h + 1);
    }
    const [tx, ty, tw, th] = L.thr;
    const [bx, by, bw, bh] = L.brk;
    box(c, tx, ty, tw, th, 10, '#20242b', '#7b8491');
    box(c, bx, by, bw, bh, 10, '#20242b', '#7b8491');
    c.fillStyle = '#050607';
    for (const k of [0.3, 0.7]) c.fillRect(tx + tw * k - 4, ty + 18, 8, th - 30);
    c.fillRect(bx + bw / 2 - 4, by + 18, 8, bh - 30);
    for (let i = 0; i <= 8; i++) { c.fillStyle = '#aab2bd'; c.fillRect(tx + tw / 2 - 5, ty + 20 + (i * (th - 36)) / 8, 10, 1); }
    txt(c, 'MANETES', tx + tw / 2, ty + 9, 9);
    txt(c, 'FREIO', bx + bw / 2, by + 9, 9, '#ffb020');
  }

  const tape = (c, x, y, w, h, v, step, unit) => {
    c.fillStyle = '#000a'; c.fillRect(x, y, w, h);
    const px = h / (step * 6);
    for (let t = Math.floor(v / step - 4) * step; t < v + step * 4; t += step) {
      const yy = y + h / 2 - (t - v) * px;
      if (t < 0) continue;
      c.fillStyle = '#cfd6de'; c.fillRect(x + w - 5, yy, 5, 1);
      txt(c, t, x + w / 2 - 3, yy, 8, '#cfd6de');
    }
    box(c, x + 1, y + h / 2 - 9, w - 2, 18, 3, '#000', '#fff');
    txt(c, Math.round(v), x + w / 2, y + h / 2, Math.min(11, w / 4), '#39ff88');
    txt(c, unit, x + w / 2, y + 8, 9, '#22d3ee');
  };

  const dial = (c, x, y, r, f, label) => {
    dot(c, x, y, r + 4, '#8a929e'); dot(c, x, y, r + 2, '#111318'); dot(c, x, y, r, '#05070a');
    c.strokeStyle = '#e8eef5'; c.lineWidth = 1.2;
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; const k = i % 2 ? 0.86 : 0.74; line(c, x + Math.sin(a) * r * k, y - Math.cos(a) * r * k, x + Math.sin(a) * r * 0.95, y - Math.cos(a) * r * 0.95); }
    txt(c, label, x, y + r * 0.4, 8, '#22d3ee');
    const a = f * Math.PI * 2;
    c.strokeStyle = '#fff'; c.lineWidth = 2.5; line(c, x, y, x + Math.sin(a) * r * 0.8, y - Math.cos(a) * r * 0.8);
    dot(c, x, y, 3, '#c9d1da');
  };

  // Instrumentos vivos
  function drawLive(c, L, s) {
    const { W, oh, gl } = L;
    const pad = (d) => String((Math.round(d) + 360) % 360).padStart(3, '0');
    box(c, W / 2 - 34, oh + 2, 68, 22, 5, '#111318', '#7b8491');
    txt(c, `${pad(s.hdg - 30)} ${pad(s.hdg)} ${pad(s.hdg + 30)}`, W / 2, oh + 13, 8);
    // HUD: vetor de voo e mira
    c.strokeStyle = '#39ff88'; c.lineWidth = 1.5;
    const wc = (oh + gl) / 2;
    line(c, W / 2 - 14, wc, W / 2 - 5, wc); line(c, W / 2 + 5, wc, W / 2 + 14, wc);
    if (s.fpm) {
      const [x, y] = s.fpm;
      if (y > oh + 34 && y < gl - 30) {
        c.beginPath(); c.arc(x, y, 6, 0, 7); c.stroke();
        line(c, x - 16, y, x - 6, y); line(c, x + 6, y, x + 16, y); line(c, x, y - 12, x, y - 6);
      }
    }
    // piloto automático
    const mw = (W - 12) / 4;
    [['VEL km/h', Math.round(s.spd)], ['PROA', pad(s.hdg)], ['ALT km', Math.round(s.alt)], ['MODO', s.mode]].forEach(([label, v], i) => {
      const x = 6 + i * mw;
      txt(c, label, x + mw / 2, gl + 5, 8, '#dfe5ec');
      box(c, x + 9, gl + 12, mw - 18, 19, 3, '#050607', '#8a929e');
      txt(c, v, x + mw / 2, gl + 22, Math.min(12, mw / 7), i === 3 ? '#39ff88' : '#ffb020');
    });
    // PFD
    {
      const [x, y, w, h] = L.pfd;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const k = h / 1.4;
      c.save(); c.beginPath(); c.roundRect(x, y, w, h, 6); c.clip();
      c.save(); c.translate(cx, cy); c.rotate(-s.roll); c.translate(0, s.pitch * k);
      c.fillStyle = '#1d6fd6'; c.fillRect(-w * 3, -h * 4, w * 6, h * 4);
      c.fillStyle = '#86561f'; c.fillRect(-w * 3, 0, w * 6, h * 4);
      c.fillStyle = '#fff'; c.fillRect(-w * 3, -1, w * 6, 2);
      for (let d = -60; d <= 60; d += 10) {
        if (!d) continue;
        const yy = (-d * Math.PI * k) / 180;
        const ww = d % 20 ? 11 : 20;
        c.fillStyle = '#fff'; c.fillRect(-ww, yy, ww * 2, 1.5);
        txt(c, Math.abs(d), -ww - 9, yy, 8);
      }
      c.restore();
      c.strokeStyle = '#ffd21f'; c.lineWidth = 3;
      for (const m of [-1, 1]) { line(c, cx + m * w * 0.21, cy, cx + m * w * 0.08, cy); line(c, cx + m * w * 0.08, cy, cx + m * w * 0.08, cy + 7); }
      c.fillStyle = '#ffd21f'; c.fillRect(cx - 3, cy - 3, 6, 6);
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, h * 0.4, -2.3, -0.84); c.stroke();
      c.save(); c.translate(cx, cy); c.rotate(-s.roll); c.beginPath(); c.moveTo(0, -h * 0.39); c.lineTo(-5, -h * 0.31); c.lineTo(5, -h * 0.31); c.fillStyle = '#ffd21f'; c.fill(); c.restore();
      tape(c, x, y, w * 0.22, h, s.spd, 500, 'km/h');
      tape(c, x + w * 0.78, y, w * 0.22, h, s.alt, 50, 'km');
      c.restore();
    }
    // tela de navegação
    {
      const [x, y, w, h] = L.nd;
      const cx = x + w / 2;
      const cy = y + h * 0.56;
      const R = Math.min(w, h) * 0.38;
      c.save(); c.beginPath(); c.roundRect(x, y, w, h, 6); c.clip();
      c.fillStyle = '#030608'; c.fillRect(x, y, w, h);
      c.strokeStyle = '#cfd6de'; c.lineWidth = 1.2; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
      c.setLineDash([3, 4]); c.beginPath(); c.arc(cx, cy, R / 2, 0, 7); c.stroke(); c.setLineDash([]);
      for (let d = 0; d < 360; d += 30) {
        const a = ((d - s.hdg) * Math.PI) / 180;
        const sn = Math.sin(a);
        const cs = -Math.cos(a);
        line(c, cx + sn * R, cy + cs * R, cx + sn * (R - 4), cy + cs * (R - 4));
        txt(c, d ? d / 10 : 'N', cx + sn * (R + 8), cy + cs * (R + 8), 8);
      }
      for (const b of s.blips) {
        const px = cx + Math.sin(b.a) * R * b.k;
        const py = cy - Math.cos(b.a) * R * b.k;
        const col = b.sel ? '#ff3df2' : '#22d3ee';
        if (b.sel) { c.strokeStyle = col; line(c, cx, cy, px, py); }
        dot(c, px, py, b.sel ? 4 : 2, col);
        if (b.sel) txt(c, b.n, px, py - 9, 9, col);
      }
      c.beginPath(); c.moveTo(cx, cy - 8); c.lineTo(cx - 6, cy + 6); c.lineTo(cx + 6, cy + 6); c.fillStyle = '#fff'; c.fill();
      txt(c, s.near, x + 5, y + 9, 9, '#39ff88', 'left');
      txt(c, `${s.g} g`, x + w - 5, y + 9, 9, '#fff', 'right');
      c.restore();
    }
    // motores
    {
      const [x, y, w, h] = L.eng;
      box(c, x, y, w, h, 6, '#030608');
      const r = Math.min(w * 0.2, h * 0.22);
      const n1 = 22 + s.thr * 78;
      txt(c, 'N1 %', x + w / 2, y + 9, 9, '#22d3ee');
      for (const i of [0, 1]) {
        const gx = x + w * (0.27 + i * 0.46);
        const gy = y + h * 0.38;
        const end = Math.PI * (0.75 + 1.5 * (n1 / 110));
        c.lineWidth = 4;
        c.strokeStyle = '#3a414c'; c.beginPath(); c.arc(gx, gy, r, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
        c.strokeStyle = n1 > 92 ? '#ffb020' : '#39ff88'; c.beginPath(); c.arc(gx, gy, r, Math.PI * 0.75, end); c.stroke();
        c.strokeStyle = '#fff'; c.lineWidth = 2; line(c, gx, gy, gx + Math.cos(end) * r, gy + Math.sin(end) * r);
        txt(c, Math.round(n1), gx, gy + r + 8, 10);
      }
      txt(c, 'COMBUST.', x + w / 2, y + h * 0.77, 8, '#22d3ee');
      box(c, x + w * 0.1, y + h * 0.85, w * 0.8, 7, 3, '#3a414c');
      box(c, x + w * 0.1, y + h * 0.85, w * 0.8 * s.fuel, 7, 3, '#39ff88');
    }
    if (L.sb) {
      const [x, y, r] = L.sb;
      dial(c, x, y - r - 8, r, (s.alt % 1000) / 1000, 'ALT');
      dial(c, x, y + r + 8, r, s.spd / 50000, 'VEL');
    }
    // manetes e freio
    const [tx, ty, tw, th] = L.thr;
    for (const k of [0.3, 0.7]) {
      const sx = tx + tw * k;
      const hy = ty + th - 17 - s.thr * (th - 40);
      c.strokeStyle = '#aab2bd'; c.lineWidth = 6; line(c, sx, ty + th - 8, sx, hy);
      box(c, sx - tw * 0.17, hy - 10, tw * 0.34, 20, 7, grad(c, hy - 10, hy + 10, '#ffffff', '#8b939f'), '#2a2e35');
    }
    txt(c, `${Math.round(s.thr * 100)}%`, tx + tw / 2, ty + th - 6, 9, '#39ff88');
    const [bx, by, bw, bh] = L.brk;
    const hy = by + 28 + (s.brake ? (bh - 56) : 0);
    c.strokeStyle = '#aab2bd'; c.lineWidth = 5; line(c, bx + bw / 2, by + bh - 10, bx + bw / 2, hy);
    box(c, bx + bw * 0.12, hy - 9, bw * 0.76, 18, 6, s.brake ? '#ff5a4d' : '#b8332a', '#3a0d0a');
    // manche
    const [yx, yy, r] = L.yoke;
    c.lineCap = 'round';
    c.strokeStyle = '#101216'; c.lineWidth = r * 0.3; line(c, yx, yy + r * 1.9, yx, yy + s.yp * r * 0.3);
    c.save(); c.translate(yx, yy + s.yp * r * 0.3); c.rotate(-s.yr * 0.55);
    for (const [w, col] of [[r * 0.36, '#08090b'], [r * 0.24, '#30353e'], [r * 0.05, '#5b636f']]) {
      c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(-r * 0.78, -r * 0.8);
      c.bezierCurveTo(-r * 1.2, -r * 0.55, -r * 1.05, r * 0.22, -r * 0.55, r * 0.18);
      c.lineTo(r * 0.55, r * 0.18);
      c.bezierCurveTo(r * 1.05, r * 0.22, r * 1.2, -r * 0.55, r * 0.78, -r * 0.8);
      c.stroke();
    }
    box(c, -r * 0.4, -r * 0.18, r * 0.8, r * 0.62, 8, '#1b1f25', '#7b8491');
    txt(c, 'NERVIY', 0, r * 0.13, Math.max(8, r * 0.16), '#dfe5ec');
    dot(c, -r * 0.8, -r * 0.8, r * 0.11, '#d0392b'); dot(c, r * 0.8, -r * 0.8, r * 0.11, '#5b636f');
    c.restore();
  }

  // ---------- simulação ----------
  async function open() {
    if (active) return;
    active = true;
    let THREE;
    let renderer;
    const root = document.createElement('div');
    const canvas = document.createElement('canvas');
    try {
      THREE = await import('/vendor/three/three.module.js');
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    } catch (err) {
      active = false;
      console.warn('globeCockpit:', err?.message);
      return;
    }
    if (!document.getElementById('globeCockpitFont')) {
      const l = document.createElement('link');
      l.id = 'globeCockpitFont'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=B612+Mono:wght@400;700&display=swap';
      document.head.appendChild(l);
    }
    const ac = new AbortController();
    const on = (target, type, fn, capture) => target.addEventListener(type, fn, { signal: ac.signal, capture });
    root.id = 'globeCockpitRoot';
    root.style.cssText = `position:fixed;inset:0;z-index:2147483000;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;font:700 12px ${FONT};color:#e8eef5`;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    const hud = document.createElement('canvas');
    hud.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;left:12px;right:12px;display:flex;gap:8px;justify-content:center';
    const key3d = 'height:30px;border-radius:5px;border:1px solid #0b0d10;background:linear-gradient(#68717f,#353b45);box-shadow:inset 0 1px #ffffff40,0 2px 0 #07080a;color:#fff;font:inherit;padding:0 14px';
    bar.innerHTML = `<select data-k="target" aria-label="Destino" style="${key3d};flex:1;max-width:220px"></select><button data-k="go" style="${key3d};color:#39ff88">Ir até lá</button><button data-k="exit" style="${key3d};color:#ffb020">Sair ✕</button>`;
    root.append(canvas, hud, bar);
    document.body.appendChild(root);
    const $ = (k) => bar.querySelector(`[data-k="${k}"]`);
    const hctx = hud.getContext('2d');
    const shell = document.createElement('canvas');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 80000);
    const textures = [];
    const loader = new THREE.TextureLoader();
    const canvasTex = (w, h, draw) => {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      draw(cv.getContext('2d'));
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; textures.push(t);
      return t;
    };
    const loadTex = (name, done, srgb = true) => {
      const roots = ['/public/assets/space/', '/assets/space/'];
      const attempt = (i) => loader.load(roots[i] + name, (t) => {
        if (ac.signal.aborted) return t.dispose();
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = renderer.capabilities.getMaxAnisotropy(); textures.push(t); done(t);
      }, undefined, () => { if (!i) attempt(1); });
      attempt(0);
    };
    const planetTex = (a, b, gas) => canvasTex(1024, 512, (x) => {
      x.fillStyle = a; x.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < (gas ? 230 : 2400); i++) {
        x.globalAlpha = Math.random() * 0.32;
        x.fillStyle = Math.random() < 0.65 ? b : '#fff';
        x.beginPath();
        if (gas) {
          const y = Math.random() * 512;
          const h = 1 + Math.random() ** 2 * 22;
          const ph = Math.random() * 7;
          for (let u = 0; u <= 1024; u += 32) x.lineTo(u, y + Math.sin(u / 81.49 + ph) * 4);
          for (let u = 1024; u >= 0; u -= 32) x.lineTo(u, y + h + Math.sin(u / 81.49 + ph) * 4);
        } else x.arc(Math.random() * 1024, Math.random() * 512, 1 + Math.random() ** 4 * 30, 0, 7);
        x.fill();
      }
    });

    // céu: Via Láctea + estrelas
    const sky = canvasTex(2048, 1024, (x) => {
      x.fillStyle = '#010207'; x.fillRect(0, 0, 2048, 1024);
      const bandY = (u, spread) => 512 + Math.sin(u / 325.95 + 1) * 230 + (Math.random() - 0.5) * Math.random() * spread;
      for (let i = 0; i < 1100; i++) {
        const u = Math.random() * 2048;
        const v = bandY(u, 300);
        const r = 8 + Math.random() * 55;
        const g = x.createRadialGradient(u, v, 0, u, v, r);
        g.addColorStop(0, ['#4a6fc022', '#7a52b01a', '#c79a7016'][i % 3]); g.addColorStop(1, '#00000000');
        x.fillStyle = g; x.fillRect(u - r, v - r, r * 2, r * 2);
      }
      for (let i = 0; i < 16000; i++) {
        const u = Math.random() * 2048;
        x.fillStyle = `rgba(${200 + Math.random() * 55},${210 + Math.random() * 45},255,${Math.random() * 0.75})`;
        x.fillRect(u, i < 11000 ? bandY(u, 340) : Math.random() * 1024, 1, 1);
      }
    });
    sky.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = sky;
    const starPos = [];
    const starCol = [];
    for (let i = 0; i < 1400; i++) {
      starPos.push(...new THREE.Vector3().randomDirection().multiplyScalar(40000).toArray());
      const k = 0.35 + Math.random() ** 3;
      starCol.push(k * (i % 5 ? 1 : 1.2), k, k * (i % 3 ? 1.2 : 0.85));
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.Float32BufferAttribute(starCol, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ vertexColors: true, size: 2, sizeAttenuation: false }));
    scene.add(stars);

    const sunDir = new THREE.Vector3(-4700, 0, 7700).normalize();
    const sunLight = new THREE.DirectionalLight('#fff4e2', 3);
    sunLight.position.copy(sunDir);
    scene.add(sunLight, new THREE.AmbientLight('#6c83b5', 0.45));

    const vert = '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vU;varying vec3 vN;varying vec3 vW;void main(){vU=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;\n#include <logdepthbuf_vertex>\n}';
    const solid = (hex) => canvasTex(4, 4, (x) => { x.fillStyle = hex; x.fillRect(0, 0, 4, 4); });
    const earthU = { dayMap: { value: planetTex('#163f86', '#2f6f47') }, nightMap: { value: solid('#000000') }, waterMap: { value: solid('#000000') }, sun: { value: sunDir } };
    const earthMat = new THREE.ShaderMaterial({
      uniforms: earthU,
      vertexShader: vert,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D dayMap,nightMap,waterMap;uniform vec3 sun;varying vec2 vU;varying vec3 vN;varying vec3 vW;
void main(){
#include <logdepthbuf_fragment>
vec3 n=normalize(vN),v=normalize(cameraPosition-vW);float d=dot(n,sun);
vec3 day=texture2D(dayMap,vU).rgb;float water=texture2D(waterMap,vU).r;
vec3 c=day*(max(d,0.)*1.5+.025);
c+=vec3(1.,.88,.62)*pow(max(dot(reflect(-sun,n),v),0.),45.)*water*1.1;
vec3 nt=texture2D(nightMap,vU).rgb;
c+=vec3(1.,.68,.3)*clamp((nt.r-nt.b*.6)*7.,0.,1.)*3.*(1.-smoothstep(-.12,.12,d));
c=mix(c,c*vec3(1.5,.8,.5),smoothstep(.28,0.,abs(d)));
float rim=pow(1.-max(dot(n,v),0.),2.6);
c+=vec3(.16,.42,1.)*rim*smoothstep(-.15,.45,d)*1.5;
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    const atmosphere = (r) => new THREE.Mesh(
      new THREE.SphereGeometry(r * 1.032, 160, 100),
      new THREE.ShaderMaterial({
        uniforms: { sun: earthU.sun },
        vertexShader: vert,
        fragmentShader: '#include <logdepthbuf_pars_fragment>\nuniform vec3 sun;varying vec2 vU;varying vec3 vN;varying vec3 vW;void main(){\n#include <logdepthbuf_fragment>\nvec3 v=normalize(cameraPosition-vW);float f=pow(clamp(dot(v,-normalize(vN))*3.6,0.,1.),1.6);float d=dot(normalize(vN),sun);vec3 c=mix(vec3(1.,.42,.12),vec3(.25,.6,1.),smoothstep(-.05,.35,d));gl_FragColor=vec4(c,f*smoothstep(-.3,.15,d));}',
        side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );

    const bodies = BODIES.map(([id, name, r, [x, z], g, c1, c2, km, gas]) => {
      const mat = id === 'earth' ? earthMat
        : id === 'sun' ? new THREE.MeshBasicMaterial({ map: planetTex(c1, c2, gas) })
          : new THREE.MeshStandardMaterial({ map: planetTex(c1, c2, gas), roughness: 0.95 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, id === 'earth' ? 256 : 96, id === 'earth' ? 180 : 64), mat);
      mesh.position.set(x, 0, z);
      scene.add(mesh);
      if (id === 'earth') mesh.add(atmosphere(r));
      if (id === 'saturn') {
        for (const [k, o] of [[1.25, 0.3], [1.46, 0.8], [1.72, 0.55], [1.98, 0.3]]) {
          const ring = new THREE.Mesh(new THREE.RingGeometry(r * k, r * (k + 0.19), 128), new THREE.MeshBasicMaterial({ color: '#cbb68a', side: THREE.DoubleSide, transparent: true, opacity: o }));
          ring.rotation.x = 1.25;
          mesh.add(ring);
        }
      }
      return { id, name, r, mu: G0 * g * r * r, mesh, km };
    });
    const earth = bodies.find((b) => b.id === 'earth');
    const moon = bodies.find((b) => b.id === 'moon');
    bodies[0].mesh.add(new THREE.Sprite(new THREE.SpriteMaterial({
      map: canvasTex(256, 256, (x) => {
        const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
        [[0, '#ffffffff'], [0.14, '#fff2c8ee'], [0.32, '#ffb34744'], [1, '#ff800000']].forEach(([s, col]) => g.addColorStop(s, col));
        x.fillStyle = g; x.fillRect(0, 0, 256, 256);
      }),
      blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    bodies[0].mesh.children[0].scale.setScalar(6000);

    loadTex('earth-day.jpg', (t) => { earthU.dayMap.value = t; });
    loadTex('earth-night.jpg', (t) => { earthU.nightMap.value = t; });
    loadTex('earth-water.png', (t) => { earthU.waterMap.value = t; }, false);
    loadTex('moon-color.jpg', (t) => { Object.assign(moon.mesh.material, { map: t, bumpMap: t, bumpScale: 2.5 }); moon.mesh.material.needsUpdate = true; });
    const cloudMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(earth.r * 1.006, 256, 180), cloudMat);
    earth.mesh.add(clouds);
    loadTex('earth-clouds.png', (t) => { Object.assign(cloudMat, { map: t, alphaMap: t, opacity: 0.92 }); cloudMat.needsUpdate = true; });

    // ---------- posição inicial: órbita baixa ----------
    const pos = new THREE.Vector3(0, 30, 108).setLength(112);
    const radial = pos.clone().normalize();
    const tangent = new THREE.Vector3(1, 0, 0);
    const orbitN = new THREE.Vector3().crossVectors(radial, tangent).normalize();
    const vel = tangent.clone().multiplyScalar(Math.sqrt(earth.mu / pos.length()));
    const omega = vel.length() / pos.length();
    const ship = new THREE.Object3D();
    const look = new THREE.Matrix4();
    const ahead = tangent.clone().multiplyScalar(Math.cos(0.6)).addScaledVector(radial, -Math.sin(0.6));
    ship.quaternion.setFromRotationMatrix(look.lookAt(pos, ahead.add(pos), radial));
    const local = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(ship.quaternion);
    const horizontal = tangent.clone().multiplyScalar(Math.cos(0.3)).addScaledVector(radial, -Math.sin(0.3));
    moon.mesh.position.copy(pos).addScaledVector(horizontal.addScaledVector(local(1, 0, 0), 0.26).normalize(), 420);

    // estação espacial (painéis solares, módulos e cápsula)
    const station = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: '#d9dde3', metalness: 0.35, roughness: 0.45 });
    const gold = new THREE.MeshStandardMaterial({ color: '#c8943a', metalness: 0.8, roughness: 0.35 });
    const cells = new THREE.MeshStandardMaterial({
      map: canvasTex(64, 256, (x) => {
        x.fillStyle = '#c4944a'; x.fillRect(0, 0, 64, 256);
        x.fillStyle = '#1b2a55';
        for (let i = 0; i < 4; i++) for (let j = 0; j < 20; j++) x.fillRect(i * 16 + 1, j * 13 + 1, 14, 11);
      }),
      metalness: 0.45, roughness: 0.35, side: THREE.DoubleSide, emissive: '#1c1408',
    });
    const part = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); station.add(m); return m; };
    part(new THREE.BoxGeometry(7.4, 0.16, 0.16), white);
    for (const x of [-3.4, -2.5, 2.5, 3.4]) for (const y of [-1, 1]) part(new THREE.PlaneGeometry(0.72, 1.9), cells, x, y * 1.08, 0);
    part(new THREE.CylinderGeometry(0.34, 0.34, 2.4, 24), white).rotation.x = Math.PI / 2;
    part(new THREE.CylinderGeometry(0.26, 0.26, 1.9, 24), white).rotation.z = Math.PI / 2;
    part(new THREE.SphereGeometry(0.36, 24, 16), gold, 0, 0, 1.3);
    part(new THREE.ConeGeometry(0.3, 0.55, 24), white, 0, 0, -1.5).rotation.x = -Math.PI / 2;
    for (const x of [-1.3, 1.3]) part(new THREE.BoxGeometry(0.45, 1.3, 0.03), white, x, -0.75, 0);
    station.position.copy(pos).add(local(-4.3, 1.6, -15));
    station.quaternion.copy(ship.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, 0.6, 0.2)));
    station.scale.setScalar(0.62);
    scene.add(station);

    // ---------- controles ----------
    const select = $('target');
    bodies.forEach((b) => select.add(new Option(b.name, b.id)));
    select.value = 'moon';
    const keys = new Set();
    const ptr = new Map();
    let L = layout(innerWidth, innerHeight);
    let throttle = 0;
    let fuel = 1;
    let auto = null;
    let raf = 0;
    let dpr = 1;
    const close = () => {
      ac.abort();
      cancelAnimationFrame(raf);
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      root.remove();
      active = false;
    };
    on($('exit'), 'click', close);
    on($('go'), 'click', () => { auto = bodies.find((b) => b.id === select.value); });
    on(window, 'keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') return close();
      keys.add(e.key.toLowerCase());
      if (e.key === ' ') e.preventDefault();
    }, true);
    on(window, 'keyup', (e) => keys.delete(e.key.toLowerCase()), true);
    on(window, 'blur', () => { keys.clear(); ptr.clear(); });
    const setThrottle = (y) => { throttle = Math.max(0, Math.min(1, (L.thr[1] + L.thr[3] - 17 - y) / (L.thr[3] - 40))); };
    on(hud, 'pointerdown', (e) => {
      const x = e.clientX;
      const y = e.clientY;
      const inside = ([rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry - 6 && y <= ry + rh + 6;
      const [yx, yy, r] = L.yoke;
      const m = inside(L.thr) ? 'thr' : inside(L.brk) ? 'brk' : Math.hypot(x - yx, y - yy) < r * 1.5 ? 'yoke' : y < L.gl ? 'look' : null;
      if (!m) return;
      ptr.set(e.pointerId, { m, x, y, dx: 0, dy: 0 });
      hud.setPointerCapture(e.pointerId);
      if (m === 'thr') setThrottle(y);
    });
    on(hud, 'pointermove', (e) => {
      const p = ptr.get(e.pointerId);
      if (!p) return;
      if (p.m === 'thr') return setThrottle(e.clientY);
      p.dx = Math.max(-1, Math.min(1, (e.clientX - p.x) / 60));
      p.dy = Math.max(-1, Math.min(1, (e.clientY - p.y) / 60));
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(hud, t, (e) => ptr.delete(e.pointerId));

    const resize = () => {
      const W = innerWidth;
      const H = innerHeight;
      L = layout(W, H);
      dpr = Math.min(devicePixelRatio || 1, 2);
      renderer.setPixelRatio(Math.min(dpr, 1.75));
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.setViewOffset(W, H, 0, H / 2 - (L.oh + L.gl) / 2, W, H); // centro da visão = centro do para-brisa
      for (const cv of [hud, shell]) { cv.width = W * dpr; cv.height = H * dpr; }
      const s = shell.getContext('2d');
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawShell(s, L);
      bar.style.top = `${L.gl + 43}px`;
    };
    on(window, 'resize', resize);
    resize();
    document.fonts?.load(`700 12px ${FONT}`).then(() => { if (!ac.signal.aborted) resize(); }).catch(() => {});

    const held = (...k) => (k.some((v) => keys.has(v)) ? 1 : 0);
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const tmp = new THREE.Vector3();
    const up = new THREE.Vector3();
    const before = new THREE.Vector3();
    const spin = new THREE.Vector3();
    const q = new THREE.Quaternion();
    let last = performance.now();
    let shake = 0;

    function step(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let pitch = held('s', 'arrowdown') - held('w', 'arrowup');
      let yaw = held('a', 'arrowleft') - held('d', 'arrowright');
      let roll = held('q') - held('e');
      let brake = held('b');
      for (const p of ptr.values()) {
        if (p.m === 'look') { pitch += p.dy; yaw -= p.dx; }
        if (p.m === 'yoke') { pitch += p.dy; roll -= p.dx; }
        if (p.m === 'brk') brake = 1;
      }
      pitch = clamp(pitch); yaw = clamp(yaw); roll = clamp(roll);
      const steering = pitch || yaw || roll;
      if (steering || brake || held('shift', 'control')) auto = null;
      throttle = Math.max(0, Math.min(1, throttle + (held('shift') - held('control')) * dt * 0.7));
      fuel = Math.max(0.05, fuel - throttle * dt * 0.0015);
      spin.lerp(tmp.set(pitch * 1.1, yaw * 0.9, roll * 1.6), 1 - Math.exp(-6 * dt));
      ship.rotateX(spin.x * dt); ship.rotateY(spin.y * dt); ship.rotateZ(spin.z * dt);

      let near = earth;
      let alt = Infinity;
      for (const b of bodies) {
        const d = pos.distanceTo(b.mesh.position) - b.r;
        if (d < alt) { alt = d; near = b; }
      }
      before.subVectors(pos, near.mesh.position).normalize();

      if (auto) {
        const to = tmp.subVectors(auto.mesh.position, pos);
        const left = to.length() - auto.r * 2.2;
        look.lookAt(pos, auto.mesh.position, ship.up.set(0, 1, 0));
        ship.quaternion.slerp(q.setFromRotationMatrix(look), 1 - Math.exp(-3 * dt));
        vel.lerp(to.normalize().multiplyScalar(Math.max(0, Math.min(1400, left * 0.9))), 1 - Math.exp(-2.5 * dt));
        if (near !== auto && alt < near.r * 0.6) vel.addScaledVector(tmp.subVectors(pos, near.mesh.position).normalize(), 300 * dt);
        if (left < 4) { // chegou: entra em órbita
          tmp.subVectors(pos, auto.mesh.position);
          const d = tmp.length();
          vel.set(0, 1, 0).cross(tmp).normalize().multiplyScalar(Math.sqrt(auto.mu / d));
          auto = null;
        }
      } else {
        const power = 6 + Math.min(260, Math.max(0, alt - 12) * 0.25);
        vel.addScaledVector(tmp.set(0, 0, -1).applyQuaternion(ship.quaternion), throttle * power * dt);
        vel.addScaledVector(tmp.set(0, held(' ') - held('c'), 0).applyQuaternion(ship.quaternion), 8 * dt);
        if (brake) vel.multiplyScalar(Math.exp(-1.4 * dt));
        // gravidade pelo inverso do quadrado, com esfera de influência
        for (const b of alt < near.r * 8 ? [near] : bodies) {
          tmp.subVectors(b.mesh.position, pos);
          const d = Math.max(b.r, tmp.length());
          vel.addScaledVector(tmp.normalize(), (b.mu / (d * d)) * dt);
        }
      }

      const air = near === earth ? Math.max(0, 1 - alt / (near.r * 0.09)) : 0;
      vel.multiplyScalar(Math.exp(-air * air * 0.9 * dt));
      pos.addScaledVector(vel, dt);
      tmp.subVectors(pos, near.mesh.position);
      const floor = near.r * 1.014 + 0.3;
      if (tmp.length() < floor) { // pouso ou quique
        tmp.normalize();
        pos.copy(near.mesh.position).addScaledVector(tmp, floor);
        const vn = vel.dot(tmp);
        if (vn < 0) {
          shake = Math.min(1, -vn / 20);
          vel.addScaledVector(tmp, vn < -6 ? -1.4 * vn : -vn).multiplyScalar(0.92);
        }
      }
      up.subVectors(pos, near.mesh.position).normalize();
      // sem comando, a nave mantém o horizonte (como em órbita real)
      if (!steering && !auto && alt < near.r * 1.5) ship.quaternion.premultiply(q.setFromUnitVectors(before, up));

      station.position.applyAxisAngle(orbitN, omega * dt);
      station.quaternion.premultiply(q.setFromAxisAngle(orbitN, omega * dt));
      clouds.rotation.y += dt * 0.004;

      shake = Math.max(0, shake - dt * 1.5);
      const rumble = calm ? 0 : (shake + air * Math.min(1, vel.length() / 40) * 0.5 + throttle * 0.05) * 0.05;
      camera.position.copy(pos).x += (Math.random() - 0.5) * rumble;
      camera.quaternion.copy(ship.quaternion);
      const base = L.P ? 86 : 72;
      camera.fov = base + Math.min(12, vel.length() / 60);
      camera.updateProjectionMatrix();
      stars.position.copy(pos);
      renderer.render(scene, camera);

      // atitude e proa em relação ao horizonte do astro mais próximo
      const fwd = local(0, 0, -1);
      const right = local(1, 0, 0);
      const top = local(0, 1, 0);
      const north = new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y).normalize();
      const east = new THREE.Vector3().crossVectors(north, up);
      const bearing = (v) => Math.atan2(v.dot(east), v.dot(north));
      const heading = bearing(fwd);
      const lv = vel.clone().applyQuaternion(q.copy(ship.quaternion).invert());
      const f = L.H / 2 / Math.tan((camera.fov * Math.PI) / 360);
      hctx.setTransform(1, 0, 0, 1, 0, 0);
      hctx.clearRect(0, 0, hud.width, hud.height);
      hctx.drawImage(shell, 0, 0);
      hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLive(hctx, L, {
        pitch: Math.asin(clamp(fwd.dot(up))) + (alt < near.r * 1.5 ? Math.acos(near.r / (near.r + Math.max(0, alt))) : 0), // horizonte visível
        roll: Math.atan2(-right.dot(up), top.dot(up)),
        hdg: ((heading * 180) / Math.PI + 360) % 360,
        spd: vel.length() * KMS * 3600,
        alt: Math.max(0, (alt * near.km) / near.r),
        g: (near.mu / Math.max(near.r, near.r + alt) ** 2 / G0).toFixed(2),
        near: near.name,
        mode: auto ? 'AUTO' : steering || throttle ? 'MANUAL' : alt < near.r * 1.5 ? 'ÓRBITA' : 'LIVRE',
        thr: throttle,
        fuel,
        brake,
        yp: pitch,
        yr: roll,
        fpm: lv.z < -0.5 ? [L.W / 2 + (lv.x / -lv.z) * f, (L.oh + L.gl) / 2 - (lv.y / -lv.z) * f] : null,
        blips: bodies.filter((b) => b !== near).map((b) => {
          tmp.subVectors(b.mesh.position, pos);
          return { n: b.name, sel: b.id === select.value, a: bearing(tmp) - heading, k: Math.min(0.92, Math.log10(tmp.length()) / 4.5) };
        }),
      });
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
  }

  // Botão que só aparece dentro do modo "Entrar no Globo"
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.id = 'globeCockpitLaunch';
  launch.textContent = '🚀 Pilotar (cabine 1ª pessoa)';
  launch.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom));z-index:2147482000;display:none;background:#0b1a2eee;color:#bfefff;border:1px solid #2bb8e6;border-radius:999px;padding:12px 18px;font:600 14px system-ui';
  launch.addEventListener('click', open);
  const sync = () => { launch.style.display = document.body.classList.contains('is-globe-immersive') ? 'block' : 'none'; };
  document.body.appendChild(launch);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
