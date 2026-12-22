(function (root) {
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  const Core = root.NexusOrbitTrackCore || null;

  const FALLBACK_SATELLITES = {
    'ORBIT-02': {
      id: 'ORBIT-02',
      status: 'OPERATIONAL',
      missionType: 'Earth Observation',
      orbitType: 'Sun-Synchronous · 98.7° Inclination',
      norad: '43218',
      cospar: '2022-056A',
      launch: '2022-11-14 14:32 UTC',
      altitudeKm: 542.6,
      velocityKms: 7.61,
      inclinationDeg: 98.7,
      eccentricity: '0.0012',
      periodMin: 94.7,
      baseLat: 12.634,
      baseLon: 45.218,
      groundTrackRate: 7.42,
      semiMajorKm: '6,878.1 km',
      apogeeKm: '548.7 km',
      perigeeKm: '536.4 km',
      rollDeg: '0.12°',
      pitchDeg: '-0.08°',
      yawDeg: '0.03°',
      rateRoll: '0.0002 °/s',
      ratePitch: '-0.0001 °/s',
      rateYaw: '0.0003 °/s',
      solarPct: 98,
      batteryPct: 86,
      busVoltage: '28.4 V',
      busCurrent: '4.2 A',
      uplinkGhz: '8.402 GHz (S-band)',
      downlinkGhz: '8.255 GHz (S-band)',
      cn0: '45.2 dBHz',
      dataRate: '12.6 Mbps',
    },
  };

  const UPCOMING_PASSES = Core?.UPCOMING_PASSES || [
    { aos: '08:37:19', los: '08:48:02', duration: '10m 43s', elev: '78.3°', status: 'Upcoming', active: true },
    { aos: '10:12:06', los: '10:22:41', duration: '10m 35s', elev: '64.7°', status: 'Upcoming', active: true },
    { aos: '12:45:33', los: '12:59:17', duration: '13m 44s', elev: '82.1°', status: 'Scheduled', active: false },
    { aos: '15:20:11', los: '15:31:02', duration: '10m 51s', elev: '70.4°', status: 'Scheduled', active: false },
    { aos: '17:56:48', los: '18:07:26', duration: '10m 38s', elev: '66.9°', status: 'Scheduled', active: false },
  ];

  // Clean crisp inline SVG icons matching OrbitTrack reference
  const NAV_ICONS = {
    dashboard: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/></svg>',
    satellites: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 12l4-4M4 7l3-3 3 3-3 3-3-3zM10 13l3-3 3 3-3 3-3-3z"/><circle cx="15" cy="5" r="1.5"/></svg>',
    tracking: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="6"/><circle cx="10" cy="10" r="2"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2"/></svg>',
    imagery: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.5" r="1.3"/><path d="M4 14l4-4 3 3 2.5-2 3.5 3"/></svg>',
    telemetry: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12h3l2-5 3 8 2-4h4"/></svg>',
    missions: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 16V4l11 3.5-11 3.5"/></svg>',
    alerts: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 3.5a4.5 4.5 0 0 1 4.5 4.5v3.2l1.5 2H4l1.5-2V8A4.5 4.5 0 0 1 10 3.5z"/><path d="M8.5 15.5a1.5 1.5 0 0 0 3 0"/></svg>',
    reports: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="3" width="12" height="14" rx="1.5"/><path d="M7 7h6M7 10.5h6M7 14h4"/></svg>',
    ranking: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 16v-5M10 16V4M14 16v-8"/><path d="M3 16h14"/></svg>',
    settings: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="2.6"/><path d="M10 3v1.8M10 15.2V17M3 10h1.8M15.2 10H17M5.1 5.1l1.3 1.3M13.6 13.6l1.3 1.3M14.9 5.1l-1.3 1.3M6.4 13.6l-1.3 1.3"/></svg>',
  };

  function metricIcon(kind) {
    const map = {
      alt: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 2l5 11H3L8 2z"/></svg>',
      vel: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 10a6 6 0 1 1 12 0"/><path d="M8 10l3-3"/></svg>',
      inc: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 13h10M3 13l8-8"/><path d="M7 13a4 4 0 0 0-1.2-2.8"/></svg>',
      ecc: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><ellipse cx="8" cy="8" rx="6" ry="3.6" transform="rotate(-25 8 8)"/></svg>',
      per: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.4"/></svg>',
      pin: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="6.5" r="2"/><path d="M8 14s4.5-4 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10 8 14 8 14z"/></svg>',
      track: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="5.2"/><path d="M3 8h10M8 2.8v10.4"/></svg>',
      att: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="2.2"/><path d="M3.5 8a4.5 4.5 0 0 1 9 0"/></svg>',
      pwr: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M9 2L4.5 9H8l-1 5 4.5-7H8l1-5z"/></svg>',
      comm: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 11a7 7 0 0 1 10 0M5.2 13a4 4 0 0 1 5.6 0"/><circle cx="8" cy="13.8" r="1"/></svg>',
    };
    return `<span class="ot-m-icon" aria-hidden="true">${map[kind] || map.track}</span>`;
  }

  let hudAudioCtx = null;

  function playHudClickSfx() {
    if (hudState && hudState.sfxEnabled === false) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!hudAudioCtx) hudAudioCtx = new AudioCtx();
      if (hudAudioCtx.state === 'suspended') hudAudioCtx.resume();
      const now = hudAudioCtx.currentTime;
      const osc = hudAudioCtx.createOscillator();
      const gain = hudAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.036);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      osc.connect(gain);
      gain.connect(hudAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.048);
    } catch {}
  }

  function spawnClickReticle(x, y) {
    playHudClickSfx();
    const reticle = document.createElement('div');
    reticle.className = 'ot-click-reticle';
    reticle.style.left = `${x}px`;
    reticle.style.top = `${y}px`;
    reticle.innerHTML = `
      <div class="ot-reticle-ring"></div>
      <div class="ot-reticle-crosshair"></div>
      <div class="ot-reticle-dot"></div>
    `;
    document.body.appendChild(reticle);
    setTimeout(() => {
      if (reticle.parentNode) reticle.parentNode.removeChild(reticle);
    }, 450);
  }

  // Procedural high-detail fractal coastal satellite observation imagery (matches Live Imagery box in photo)
  function drawCoastlineImagery(canvas, filterMode = 'RGB') {
    if (!canvas) return;
    const w = 360;
    const h = 158;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const data = img.data;

    const hash2 = (ix, iy) => {
      let n = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) ^ 0x5bf03635;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };

    const smoothNoise = (x, y) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };

    const fbm = (x, y) => (
      smoothNoise(x, y) * 0.54
      + smoothNoise(x * 2.13 + 7.1, y * 2.13 + 3.4) * 0.27
      + smoothNoise(x * 4.41 + 19.2, y * 4.41 + 11.7) * 0.13
      + smoothNoise(x * 9.17 + 31.5, y * 9.17 + 23.1) * 0.06
    );

    for (let y = 0; y < h; y++) {
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const idx = (y * w + x) * 4;

        // Harbor bay carving diagonally from lower-left (0.18, 0.88) into center (0.44, 0.44), flanked by lush peninsula ridges
        const bayCarve = Math.exp(-Math.pow((nx - (0.18 + (1 - ny) * 0.28)) * 3.4, 2)) * (1.0 - ny * 0.35);
        const terrain = fbm(nx * 5.6 + 2.4, ny * 3.8 + 1.6);
        const micro = smoothNoise(nx * 38.0, ny * 24.0);
        const elev = terrain * 0.78 + 0.24 - bayCarve * 0.34;

        // Crisp wispy cloud deck mostly sweeping across upper-right peninsula & coastal hills
        const cloudMask = Math.max(0, fbm(nx * 4.6 + 12.0, ny * 3.8 + 5.2) + (nx - 0.48) * 0.32 - 0.56) * 2.35;
        const cloudAlpha = Math.min(0.88, Math.max(0, cloudMask));

        let r;
        let g;
        let b;

        if (elev < 0.52) {
          // Ocean + coastal turquoise shoal shelf
          const shelf = Math.max(0, Math.min(1, (elev - 0.43) / 0.09));
          if (filterMode === 'IR') {
            r = 10 + shelf * 28;
            g = 24 + shelf * 46;
            b = 48 + shelf * 68;
          } else if (filterMode === 'NDVI') {
            r = 10 + shelf * 14;
            g = 34 + shelf * 58;
            b = 64 + shelf * 52;
          } else {
            r = 12 + shelf * 34 + micro * 6;
            g = 46 + shelf * 78 + micro * 10;
            b = 88 + shelf * 62 + micro * 12;
          }
        } else {
          // Landmass: coastal sand fringe, deep green forest ridges, pale urban roads
          const hLand = Math.min(1, (elev - 0.52) / 0.42);
          const urban = micro > 0.78 && hLand < 0.42 ? 1 : 0;
          if (filterMode === 'IR') {
            r = 78 + hLand * 92 + urban * 40;
            g = 40 + hLand * 48 + urban * 35;
            b = 72 + hLand * 44 + urban * 30;
          } else if (filterMode === 'NDVI') {
            r = 24 + hLand * 42;
            g = 96 + hLand * 122 + micro * 18;
            b = 42 + hLand * 36;
          } else {
            const sand = hLand < 0.05 ? 1 : 0;
            r = sand ? 148 : (42 + hLand * 54 + micro * 24 + urban * 46);
            g = sand ? 156 : (72 + hLand * 64 + micro * 26 + urban * 42);
            b = sand ? 124 : (50 + hLand * 38 + micro * 18 + urban * 38);
          }
        }

        // Composite crisp wispy clouds
        if (cloudAlpha > 0.02) {
          r = r * (1 - cloudAlpha) + 240 * cloudAlpha;
          g = g * (1 - cloudAlpha) + 247 * cloudAlpha;
          b = b * (1 - cloudAlpha) + 255 * cloudAlpha;
        }

        data[idx] = Math.max(0, Math.min(255, r));
        data[idx + 1] = Math.max(0, Math.min(255, g));
        data[idx + 2] = Math.max(0, Math.min(255, b));
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  let hudState = {
    mounted: false,
    activeNav: 'dashboard',
    activeSatId: 'ORBIT-02',
    rightTab: 'telemetry',
    bottomLeftTab: 'passes',
    bottomCenterTab: 'live',
    imageryFilter: 'RGB',
    mobileDrawer: '',
    nextPassSec: 12 * 60 + 43,
    orbitalPhase: 0,
    realRttMs: null,
    operatorName: 'Operador NEXUS',
    operatorCallsign: 'ORBIT-LEAD',
    operatorRole: 'Flight Operator',
    operatorAvatarUrl: '',
    units: 'km',
    solarCycleAuto: true,
    solarSpeed: 1,
    solarAngleDeg: 36,
    sfxEnabled: true,
    elapsedSec: 0,
    forcedLandscape: false,
    showAlertsModal: false,
    showImageModal: false,
    showOperatorDrawer: false,
    operatorDrawerTab: 'profile',
    leaderboardRows: [],
    leaderboardLoading: false,
    satScreenPos: { sx: 0.61, sy: 0.35, visible: true },
    realSatellites: [],
    realSatSource: 'snapshot',
    realSatUpdatedIso: '',
    satelliteCategory: 'all',
    selectedNoradId: 25544,
    sensors: {
      pan: true,
      ms: true,
      sar: false,
    },
    recentEvents: [
      { time: '08:21:14', text: 'Image capture completed (Mission: EO-2025-0417)' },
      { time: '08:19:03', text: 'Attitude adjustment (ΔV: 0.002 m/s)' },
      { time: '08:15:22', text: 'Downlink session started (8.255 GHz)' },
      { time: '08:12:00', text: 'Telemetry acquisition locked with Hartebeesthoek' },
    ],
  };

  function getCatalogCore() {
    return root.NexusSatelliteCatalogCore || null;
  }

  function getRealSatelliteList() {
    if (hudState.realSatellites && hudState.realSatellites.length) return hudState.realSatellites;
    const Cat = getCatalogCore();
    return Cat?.SEED_SATELLITES || [];
  }

  function getSelectedRealSat() {
    const list = getRealSatelliteList();
    if (!list.length) return null;
    return list.find((s) => Number(s.noradId) === Number(hudState.selectedNoradId)) || list[0];
  }

  function getPropagatedSelected() {
    const real = getSelectedRealSat();
    const Cat = getCatalogCore();
    if (!real || !Cat?.propagateSatellite) return null;
    return Cat.propagateSatellite(real, Date.now());
  }

  function renderConstellationPicker() {
    const Cat = getCatalogCore();
    const cats = Cat?.SATELLITE_CATEGORIES || [{ id: 'all', label: 'Todos', color: '#38bdf8' }];
    const allList = getRealSatelliteList();
    const filtered = Cat?.filterSatellitesByCategory
      ? Cat.filterSatellitesByCategory(allList, hudState.satelliteCategory)
      : allList;
    const isLive = hudState.realSatSource === 'live';
    return `
      <div class="ot-constellation-box">
        <div class="ot-constellation-head">
          <strong>Constelação (${allList.length})</strong>
          <span class="ot-source-pill ${isLive ? 'is-live' : ''}" id="otSatSourceBadge">${isLive ? 'CelesTrak · AO VIVO' : 'Snapshot GP'}</span>
        </div>
        <div class="ot-cat-row" role="tablist" aria-label="Filtrar satélites">
          ${cats.map((c) => `
            <button type="button" class="ot-cat-chip ${hudState.satelliteCategory === c.id ? 'active' : ''}" data-ot-satcat="${esc(c.id)}" style="--cat-col:${esc(c.color)};">
              ${esc(c.label)}
            </button>
          `).join('')}
        </div>
        <div class="ot-sat-list" id="otSatPickerList">
          ${filtered.slice(0, 18).map((s) => {
            const active = Number(s.noradId) === Number(hudState.selectedNoradId);
            const col = Cat?.getCategoryColor ? Cat.getCategoryColor(s.category) : '#38bdf8';
            return `
              <button type="button" class="ot-sat-pick ${active ? 'active' : ''}" data-ot-norad="${s.noradId}">
                <i style="background:${esc(col)};"></i>
                <span>${esc(s.name)}</span>
                <small class="tabular-nums">${s.noradId}</small>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function formatAltUnit(km) {
    const n = Number(km) || 0;
    return hudState.units === 'mi'
      ? `${(n * 0.621371).toFixed(1)} mi`
      : `${n.toFixed(1)} km`;
  }

  function formatVelUnit(kms) {
    const n = Number(kms) || 0;
    return hudState.units === 'mi'
      ? `${(n * 0.621371).toFixed(2)} mi/s`
      : `${n.toFixed(2)} km/s`;
  }

  function getOperatorInitials(name) {
    const parts = String(name || 'OP').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  let clockTimer = null;

  function getCurrentSat() {
    const base = Core?.getSatellitePreset
      ? Core.getSatellitePreset(hudState.activeSatId)
      : (FALLBACK_SATELLITES[hudState.activeSatId] || FALLBACK_SATELLITES['ORBIT-02']);
    const real = getSelectedRealSat();
    const prop = getPropagatedSelected();
    if (real && prop) {
      return {
        ...base,
        id: real.name,
        norad: String(real.noradId),
        cospar: real.intlId || base.cospar,
        missionType: real.category === 'station' ? 'Space Station' : (real.category === 'weather' ? 'Meteorology' : (real.category === 'gps' ? 'Navigation GNSS' : (real.category === 'starlink' ? 'LEO Broadband' : 'Earth / Space Science'))),
        orbitType: `${prop.altitudeKm > 20000 ? 'GEO/MEO' : 'LEO'} · ${prop.inclinationDeg.toFixed(1)}° Inclination`,
        altitudeKm: Number(prop.altitudeKm.toFixed(1)),
        velocityKms: Number(prop.speedKms.toFixed(2)),
        inclinationDeg: Number(prop.inclinationDeg.toFixed(1)),
        eccentricity: real.eccentricity.toFixed(4),
        periodMin: Number(prop.periodMin.toFixed(1)),
        apogeeKm: `${Math.round(prop.apogeeKm).toLocaleString('en-US')} km`,
        perigeeKm: `${Math.round(prop.perigeeKm).toLocaleString('en-US')} km`,
        semiMajorKm: `${Math.round((prop.apogeeKm + prop.perigeeKm) * 0.5 + 6371).toLocaleString('en-US')} km`,
        baseLat: prop.latDeg,
        baseLon: prop.lonDeg,
      };
    }
    return base;
  }

  function getLiveCoords() {
    const prop = getPropagatedSelected();
    if (prop) {
      return {
        latText: `${Math.abs(prop.latDeg).toFixed(3)}° ${prop.latDeg >= 0 ? 'N' : 'S'}`,
        lonText: `${Math.abs(prop.lonDeg).toFixed(3)}° ${prop.lonDeg >= 0 ? 'E' : 'W'}`,
        lat: prop.latDeg,
        lon: prop.lonDeg,
        mapX: prop.mapX,
        mapY: prop.mapY,
      };
    }
    const sat = getCurrentSat();
    if (Core?.computeOrbitalCoords) {
      return Core.computeOrbitalCoords(sat, hudState.orbitalPhase);
    }
    const lat = sat.baseLat + Math.sin(hudState.orbitalPhase) * 8.4;
    const lon = ((sat.baseLon + hudState.orbitalPhase * 18 + 180) % 360) - 180;
    return {
      latText: `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'}`,
      lonText: `${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'W'}`,
      lat,
      lon,
      mapX: Math.max(18, Math.min(222, ((lon + 180) / 360) * 240)),
      mapY: Math.max(14, Math.min(96, ((90 - lat) / 180) * 110)),
    };
  }

  function formatUtcNow() {
    return Core?.formatUtcStamp ? Core.formatUtcStamp(new Date()) : new Date().toISOString().replace('T', ' ').slice(0, 19);
  }

  function formatCountdown(sec) {
    return Core?.formatCountdownSec ? Core.formatCountdownSec(sec) : `in ${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`;
  }

  function renderRightTabContent() {
    const sat = getCurrentSat();
    const coords = getLiveCoords();
    if (hudState.rightTab === 'attitude') {
      return `
        <div class="ot-telem-cols">
          <div class="ot-kv-list">
            <div class="ot-subhead">Attitude (ECI)</div>
            <div class="ot-kv"><span>${metricIcon('att')} Roll</span><strong>${esc(sat.rollDeg)}</strong></div>
            <div class="ot-kv"><span>${metricIcon('att')} Pitch</span><strong>${esc(sat.pitchDeg)}</strong></div>
            <div class="ot-kv"><span>${metricIcon('att')} Yaw</span><strong>${esc(sat.yawDeg)}</strong></div>
            <div class="ot-kv"><span>${metricIcon('track')} Nadir Error</span><strong>0.04°</strong></div>
          </div>
          <div class="ot-kv-list">
            <div class="ot-subhead">Angular Rate</div>
            <div class="ot-kv"><span>Roll</span><strong>${esc(sat.rateRoll)}</strong></div>
            <div class="ot-kv"><span>Pitch</span><strong>${esc(sat.ratePitch)}</strong></div>
            <div class="ot-kv"><span>Yaw</span><strong>${esc(sat.rateYaw)}</strong></div>
            <div class="ot-kv"><span>Reaction Wheels</span><strong>4.1k RPM</strong></div>
          </div>
        </div>
      `;
    }
    if (hudState.rightTab === 'thermal') {
      return `
        <div class="ot-telem-cols">
          <div class="ot-kv-list">
            <div class="ot-kv"><span>OBC Core Temp</span><strong>+21.4 °C</strong></div>
            <div class="ot-kv"><span>S-Band HPA</span><strong>+34.8 °C</strong></div>
            <div class="ot-kv"><span>Battery Pack</span><strong>+18.2 °C</strong></div>
          </div>
          <div class="ot-kv-list">
            <div class="ot-kv"><span>Optical Bench</span><strong>+19.9 °C</strong></div>
            <div class="ot-kv"><span>Solar Panel A</span><strong>+58.1 °C</strong></div>
            <div class="ot-kv"><span>Radiator Louvers</span><strong class="tone-ok">NOMINAL</strong></div>
          </div>
        </div>
      `;
    }
    if (hudState.rightTab === 'power') {
      return `
        <div class="ot-telem-cols">
          <div class="ot-kv-list">
            <div class="ot-subhead">Power System</div>
            <div class="ot-kv"><span>${metricIcon('pwr')} Solar Array</span><strong class="tone-ok">${sat.solarPct}%</strong></div>
            <div class="ot-kv"><span>${metricIcon('pwr')} Battery</span><strong class="tone-ok">${sat.batteryPct}%</strong></div>
            <div class="ot-kv"><span>${metricIcon('pwr')} Bus Voltage</span><strong>${esc(sat.busVoltage)}</strong></div>
            <div class="ot-kv"><span>${metricIcon('pwr')} Bus Current</span><strong>${esc(sat.busCurrent)}</strong></div>
          </div>
          <div class="ot-kv-list">
            <div class="ot-subhead">Margins</div>
            <div class="ot-kv"><span>Peak Power</span><strong>119.3 W</strong></div>
            <div class="ot-kv"><span>Eclipse Margin</span><strong>31 min</strong></div>
            <div class="ot-kv"><span>EPS Status</span><strong class="tone-ok">NOMINAL</strong></div>
          </div>
        </div>
      `;
    }
    if (hudState.rightTab === 'comm') {
      return `
        <div class="ot-kv-list">
          <div class="ot-subhead">Communication Links</div>
          <div class="ot-kv"><span>${metricIcon('comm')} Uplink</span><strong>${esc(sat.uplinkGhz)}</strong><span class="ot-pill-ok">LOCKED</span></div>
          <div class="ot-kv"><span>${metricIcon('comm')} Downlink</span><strong>${esc(sat.downlinkGhz)}</strong><span class="ot-pill-ok">LOCKED</span></div>
          <div class="ot-kv"><span>${metricIcon('comm')} Signal Strength (CN₀)</span><strong>${esc(sat.cn0)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('comm')} Data Rate</span><strong>${esc(sat.dataRate)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('track')} Ground Ping</span><strong id="otCommRealRtt">${hudState.realRttMs !== null ? `${hudState.realRttMs} ms` : '14 ms'}</strong></div>
        </div>
      `;
    }

    // Default Telemetry Tab matching reference screenshot two-column hierarchy with icons
    return `
      <div class="ot-telem-cols">
        <div class="ot-kv-list">
          <div class="ot-kv"><span>${metricIcon('alt')} Altitude (mean)</span><strong id="otTelemAlt">${esc(formatAltUnit(sat.altitudeKm))}</strong></div>
          <div class="ot-kv"><span>${metricIcon('vel')} Velocity</span><strong id="otTelemVel">${esc(formatVelUnit(sat.velocityKms))}</strong></div>
          <div class="ot-kv"><span>${metricIcon('inc')} Inclination</span><strong id="otTelemIncl">${sat.inclinationDeg}°</strong></div>
          <div class="ot-kv"><span>${metricIcon('ecc')} Eccentricity</span><strong>${esc(sat.eccentricity)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('per')} Period</span><strong>${sat.periodMin} min</strong></div>
          <div class="ot-kv"><span>${metricIcon('pin')} Latitude</span><strong id="otTelemLat">${esc(coords.latText)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('pin')} Longitude</span><strong id="otTelemLon">${esc(coords.lonText)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('track')} Ground Track Rate</span><strong>${sat.groundTrackRate} km/s</strong></div>
        </div>
        <div class="ot-kv-list">
          <div class="ot-subhead">Attitude (ECI)</div>
          <div class="ot-kv"><span>${metricIcon('att')} Roll</span><strong>${esc(sat.rollDeg)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('att')} Pitch</span><strong>${esc(sat.pitchDeg)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('att')} Yaw</span><strong>${esc(sat.yawDeg)}</strong></div>
          <div class="ot-subhead" style="margin-top:4px;">${metricIcon('att')} Angular Rate</div>
          <div class="ot-kv"><span>Roll</span><strong>${esc(sat.rateRoll)}</strong></div>
          <div class="ot-kv"><span>Pitch</span><strong>${esc(sat.ratePitch)}</strong></div>
          <div class="ot-kv"><span>Yaw</span><strong>${esc(sat.rateYaw)}</strong></div>
          <div class="ot-subhead" style="margin-top:4px;">Power System</div>
          <div class="ot-kv"><span>${metricIcon('pwr')} Solar Array</span><strong class="tone-ok">${sat.solarPct}%</strong></div>
          <div class="ot-kv"><span>${metricIcon('pwr')} Battery</span><strong class="tone-ok">${sat.batteryPct}%</strong></div>
          <div class="ot-kv"><span>${metricIcon('pwr')} Bus Voltage</span><strong>${esc(sat.busVoltage)}</strong></div>
          <div class="ot-kv"><span>${metricIcon('pwr')} Bus Current</span><strong>${esc(sat.busCurrent)}</strong></div>
        </div>
      </div>
    `;
  }

  function renderBottomLeftContent() {
    const sat = getCurrentSat();
    if (hudState.bottomLeftTab === 'tle') {
      return `
        <pre class="ot-tle-pre">1 ${sat.norad}U ${sat.cospar.slice(0, 7)}  25117.35041667  .00001420  00000-0  68412-4 0  9994
2 ${sat.norad}  ${sat.inclinationDeg.toFixed(4)} 194.2810 0012000  88.4120 271.8321 15.08421910142108</pre>
        <p class="ot-sim-note">SGP4 Two-Line Element · NORAD ${esc(sat.norad)}</p>
      `;
    }
    if (hudState.bottomLeftTab === 'ephemeris') {
      return `
        <div class="ot-kv-list" style="margin-top:6px;">
          <div class="ot-kv"><span>R_x (ECI)</span><strong>-3812.44 km</strong></div>
          <div class="ot-kv"><span>R_y (ECI)</span><strong>+5421.18 km</strong></div>
          <div class="ot-kv"><span>R_z (ECI)</span><strong>+1498.72 km</strong></div>
          <div class="ot-kv"><span>V_mag</span><strong>${sat.velocityKms} km/s</strong></div>
        </div>
      `;
    }
    if (hudState.bottomLeftTab === 'orbit') {
      return `
        <div class="ot-kv-list" style="margin-top:6px;">
          <div class="ot-kv"><span>Regime</span><strong>${esc(sat.orbitType)}</strong></div>
          <div class="ot-kv"><span>RAAN</span><strong>194.28°</strong></div>
          <div class="ot-kv"><span>Argument of Perigee</span><strong>88.41°</strong></div>
          <div class="ot-kv"><span>Mean Motion</span><strong>15.08 rev/day</strong></div>
        </div>
      `;
    }
    return `
      <div class="ot-passes-head">
        <strong>Upcoming Passes (next 24 hours)</strong>
        <button type="button" class="ot-view-all-link" id="otViewAllPassesBtn">View All →</button>
      </div>
      <div class="ot-table-wrap">
        <table class="ot-passes-table tabular-nums">
          <thead>
            <tr><th>AOS (UTC)</th><th>LOS (UTC)</th><th>Duration</th><th>Max Elev.</th><th>Status</th></tr>
          </thead>
          <tbody>
            ${UPCOMING_PASSES.map((p) => `
              <tr>
                <td>${esc(p.aos)}</td>
                <td>${esc(p.los)}</td>
                <td>${esc(p.duration)}</td>
                <td>${esc(p.elev)}</td>
                <td><span class="ot-status-dot ${p.active ? 'is-up' : ''}">●</span> ${esc(p.status)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderBottomCenterContent() {
    if (hudState.bottomCenterTab === 'recent') {
      return `
        <div class="ot-recent-imgs">
          <div class="ot-img-thumb" id="otThumb1"><strong>EO-2025-0417</strong><small>08:21 UTC · Coastline RGB · 1.2 m/px</small></div>
          <div class="ot-img-thumb" id="otThumb2"><strong>EO-2025-0416</strong><small>06:48 UTC · Harbor SAR · 3.0 m/px</small></div>
          <div class="ot-img-thumb" id="otThumb3"><strong>EO-2025-0415</strong><small>05:12 UTC · Delta MS · 4.0 m/px</small></div>
        </div>
      `;
    }
    if (hudState.bottomCenterTab === 'analysis') {
      return `
        <div class="ot-kv-list" style="margin-top:6px;">
          <div class="ot-kv"><span>Cloud Cover</span><strong>14.2%</strong></div>
          <div class="ot-kv"><span>Coastal Albedo</span><strong>0.28 NDVI</strong></div>
          <div class="ot-kv"><span>Radiometric SNR</span><strong>41.8 dB</strong></div>
          <div class="ot-kv"><span>Downlink RTT</span><strong id="otLiveImgRtt">${hudState.realRttMs !== null ? `${hudState.realRttMs} ms` : '14 ms'}</strong></div>
        </div>
      `;
    }
    return `
      <div class="ot-imagery-frame" id="otImageryFrame">
        <div class="ot-imagery-canvas-wrap">
          <canvas id="otCoastlineCanvas" class="ot-coastline-canvas" aria-label="Imagem orbital costeira em tempo real"></canvas>
          <div class="ot-imagery-reticle"></div>
        </div>
        <div class="ot-imagery-meta tabular-nums">
          <div><small>Captured</small><strong>08:21:14 UTC</strong></div>
          <div><small>Resolution</small><strong>1.2 m / px</strong></div>
          <div><small>Swath</small><strong>12.8 km</strong></div>
          <div class="ot-imagery-actions">
            <button type="button" class="ot-rgb-badge" id="otRgbFilterBtn" title="Alternar espectro RGB / IR / NDVI">${esc(hudState.imageryFilter)}</button>
            <button type="button" class="ot-expand-img-btn" id="otExpandImgBtn" title="Expandir Imagem">⛶</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderSatelliteThumbSvg() {
    return `
      <div class="ot-sat-thumb-box" aria-hidden="true">
        <svg viewBox="0 0 64 64" class="ot-sat-thumb-svg">
          <defs>
            <linearGradient id="otSolarGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#3b82f6"/>
              <stop offset="100%" stop-color="#1e3a8a"/>
            </linearGradient>
            <linearGradient id="otBusGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#facc15"/>
              <stop offset="100%" stop-color="#a16207"/>
            </linearGradient>
          </defs>
          <rect x="4" y="24" width="20" height="12" rx="1.5" transform="rotate(-18 14 30)" fill="url(#otSolarGrad)" stroke="#93c5fd" stroke-width="0.9"/>
          <rect x="40" y="28" width="20" height="12" rx="1.5" transform="rotate(-18 50 34)" fill="url(#otSolarGrad)" stroke="#93c5fd" stroke-width="0.9"/>
          <line x1="22" y1="30" x2="42" y2="34" stroke="#cbd5e1" stroke-width="1.6"/>
          <rect x="26" y="20" width="12" height="22" rx="2" fill="url(#otBusGrad)" stroke="#fef08a" stroke-width="0.9"/>
          <circle cx="32" cy="44" r="4" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="0.8"/>
          <path d="M27 17h10l-2-4h-6z" fill="#94a3b8"/>
        </svg>
      </div>
    `;
  }

  function getLocalOffsetInsideStage(el, rootContainer) {
    let x = 0;
    let y = 0;
    let cur = el;
    while (cur && cur !== rootContainer) {
      x += cur.offsetLeft || 0;
      y += cur.offsetTop || 0;
      cur = cur.offsetParent;
    }
    return { x, y };
  }

  function updateCalloutLeaderDom(satPos) {
    const pos = satPos || hudState.satScreenPos || { sx: 0.61, sy: 0.35, visible: true };
    const stageEl = document.getElementById('otCenterStage');
    const cardEl = document.getElementById('otSatReticleCard');
    const lineEl = document.getElementById('otSatLeaderLine');
    const dotEl = document.getElementById('otSatLeaderDot');
    if (!stageEl || !cardEl || !lineEl || !dotEl) return;

    const sw = stageEl.clientWidth || 600;
    const sh = stageEl.clientHeight || 420;
    const canvasEl = document.getElementById('earthGlobe');
    const stageRoot = document.getElementById('centralGlobalStage') || document.body;

    let rawX;
    let rawY;
    if (document.body.classList.contains('ot-forced-landscape')) {
      const cw = canvasEl?.clientWidth || stageRoot.clientWidth || 844;
      const ch = canvasEl?.clientHeight || stageRoot.clientHeight || 390;
      const off = getLocalOffsetInsideStage(stageEl, stageRoot);
      rawX = pos.sx * cw - off.x;
      rawY = pos.sy * ch - off.y;
    } else if (canvasEl) {
      const cRect = canvasEl.getBoundingClientRect();
      const sRect = stageEl.getBoundingClientRect();
      rawX = (cRect.left + pos.sx * cRect.width) - sRect.left;
      rawY = (cRect.top + pos.sy * cRect.height) - sRect.top;
    } else {
      const sRect = stageEl.getBoundingClientRect();
      rawX = pos.sx * (window.innerWidth || 1440) - sRect.left;
      rawY = pos.sy * (window.innerHeight || 900) - sRect.top;
    }

    const satX = Math.max(20, Math.min(sw - 20, rawX));
    const satY = Math.max(20, Math.min(sh - 20, rawY));

    const isRot = document.body.classList.contains('ot-forced-landscape');
    const cardWidth = cardEl.offsetWidth || (isRot ? 100 : 126);
    const cardHeight = cardEl.offsetHeight || (isRot ? 54 : 68);
    const onRightHalf = satX >= sw * 0.48;
    let cardLeft;
    let cardTop;
    let lineEndX;
    let lineEndY;

    if (onRightHalf) {
      const rightGap = isRot ? 18 : 26;
      const fitsBeside = satX + rightGap + cardWidth <= sw - 8;
      if (fitsBeside) {
        cardLeft = satX + rightGap;
        cardTop = Math.max(10, Math.min(sh - cardHeight - 10, satY - (isRot ? 42 : 56)));
        lineEndX = cardLeft;
        lineEndY = cardTop + cardHeight * 0.5;
      } else {
        // Place neatly above-right in dark sky above satellite wing (never covering Earth center)
        cardLeft = Math.max(sw * 0.54, sw - cardWidth - 10);
        const placeAbove = satY - cardHeight - (isRot ? 28 : 44) >= 8;
        cardTop = placeAbove
          ? satY - cardHeight - (isRot ? 28 : 44)
          : Math.min(sh - cardHeight - 10, satY + (isRot ? 36 : 52));
        lineEndX = cardLeft + cardWidth * 0.25;
        lineEndY = placeAbove ? (cardTop + cardHeight) : cardTop;
      }
    } else {
      const leftGap = isRot ? 22 : 38;
      cardLeft = Math.max(8, satX - leftGap - cardWidth);
      cardTop = Math.max(10, Math.min(sh - cardHeight - 10, satY - (isRot ? 34 : 46)));
      lineEndX = cardLeft + cardWidth;
      lineEndY = cardTop + cardHeight * 0.5;
    }

    cardEl.style.left = `${Math.round(cardLeft)}px`;
    cardEl.style.top = `${Math.round(cardTop)}px`;
    lineEl.setAttribute('x1', String(Math.round(satX)));
    lineEl.setAttribute('y1', String(Math.round(satY)));
    lineEl.setAttribute('x2', String(Math.round(lineEndX)));
    lineEl.setAttribute('y2', String(Math.round(lineEndY)));
    dotEl.setAttribute('cx', String(Math.round(satX)));
    dotEl.setAttribute('cy', String(Math.round(satY)));
  }

  function renderFullMarkup(rootEl) {
    if (!rootEl) return;
    const sat = getCurrentSat();
    const coords = getLiveCoords();
    const mobileOpen = hudState.mobileDrawer;
    const gTrackX = coords.mapX ?? Math.max(18, Math.min(222, ((coords.lon + 180) / 360) * 240));
    const gTrackY = coords.mapY ?? Math.max(14, Math.min(96, ((90 - coords.lat) / 180) * 110));

    rootEl.className = `globe-immersive-ui ot-hud-root ${hudState.forcedLandscape ? 'ot-forced-landscape' : ''}`;
    document.body.classList.toggle('ot-forced-landscape', Boolean(hudState.forcedLandscape));

    rootEl.innerHTML = `
      <div class="immersive-atmosphere-arc" aria-hidden="true"></div>

      <!-- OrbitTrack Top Bar (Exact Match to Reference Photo + Discrete NEXUS Controls) -->
      <header class="immersive-topbar ot-topbar">
        <div class="ot-top-left">
          <div class="ot-logo-mark">
            <span class="ot-brand-orbit-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28" fill="none">
                <circle cx="14" cy="14" r="9.5" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="16 6"/>
                <circle cx="14" cy="14" r="4.5" fill="#0ea5e9" fill-opacity="0.28" stroke="#7dd3fc" stroke-width="1.4"/>
                <circle cx="21" cy="7" r="2.2" fill="#38bdf8"/>
              </svg>
            </span>
            <div>
              <strong>OrbitTrack</strong>
              <small>SATELLITE OPERATIONS</small>
            </div>
          </div>
          <div class="ot-mission-state">
            <span class="ot-mc-icon" aria-hidden="true">
              <svg viewBox="0 0 18 18" fill="none" stroke="#38bdf8" stroke-width="1.5"><path d="M5 13L13 5M3 9a6 6 0 0 1 6-6M7 15a8 8 0 0 0 8-8"/></svg>
            </span>
            <span>Mission Control</span>
            <span class="ot-online-status"><i class="ot-online-dot"></i> ONLINE</span>
          </div>
          <div class="ot-utc-clock tabular-nums" id="otUtcClock">UTC ${esc(formatUtcNow())}</div>
          <button type="button" class="ot-global-pill" id="otGlobalViewBtn" title="Centralizar Globo">
            <svg viewBox="0 0 16 16" fill="none" stroke="#38bdf8" stroke-width="1.3" width="13" height="13"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2a9 9 0 0 1 0 12M8 2a9 9 0 0 0 0 12"/></svg>
            Global View
          </button>
        </div>

        <div class="immersive-top-actions ot-top-right">
          <div class="ot-3d-modes-group">
            <button type="button" class="ot-board-ship-btn" id="otBoardSpacecraftBtn" title="Customizar e pilotar a espaçonave em 1ª ou 3ª pessoa">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" width="14" height="14" aria-hidden="true"><path d="M10 2.5c2.2 2.4 3.4 5.5 3.4 8.5l2.1 2.2v1.8l-3.1-1-1.2 2h-2.4l-1.2-2-3.1 1v-1.8l2.1-2.2c0-3 1.2-6.1 3.4-8.5z"/><circle cx="10" cy="9" r="1.3" fill="currentColor"/></svg>
              <span>Entrar na Nave</span>
            </button>
            <button type="button" class="ot-board-ship-btn ot-sasuke-btn" id="otLaunchSasukeBtn" title="Explorar superfície lunar 3D com Sasuke & Sharingan">
              <span>🌙 Lua · Sasuke</span>
            </button>
            <button type="button" class="ot-board-ship-btn ot-goku-btn" id="otLaunchGokuBtn" title="Explorar Marte/Lua 3D com Goku SSJ & Kamehameha">
              <span>⚡ Goku 3D</span>
            </button>
          </div>
          <div class="ot-discrete-nexus-controls">
            <button type="button" class="ot-discrete-btn ot-mute-btn" id="otMuteBtn" title="Silenciar/Ativar Áudio" aria-label="Alternar áudio">${root.NexusSpaceAudio?.isMuted?.() ? '🔇 <span>Mudo</span>' : '🔊 <span>Som</span>'}</button>
            <button type="button" class="ot-discrete-btn" id="otToggleOrientationBtn" title="Alternar Rotação Horizontal (Modo Jogo)">
              🔄 <span>Girar</span>
            </button>
            <button type="button" class="ot-discrete-btn" id="otToggleFullscreenBtn" title="Tela Cheia">
              ⛶
            </button>
            <button type="button" class="exit-immersive-btn ot-discrete-exit" id="exitImmersiveGlobeBtn" title="Voltar ao NEXUS (ESC)">
              ✕ <span>Sair</span>
            </button>
          </div>
          <button type="button" class="ot-bell-btn" id="otAlertsBellBtn" aria-label="Alertas de Satélite" title="Alertas de Satélite">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" width="16" height="16"><path d="M10 3a4.5 4.5 0 0 1 4.5 4.5v3.4l1.5 2H4l1.5-2V7.5A4.5 4.5 0 0 1 10 3z"/><path d="M8.5 15.5a1.5 1.5 0 0 0 3 0"/></svg>
            <span class="ot-bell-badge">3</span>
          </button>
          <button type="button" class="ot-operator-pill" id="otOperatorBadge" title="Perfil do Operador, Ciclo Solar e Ranking">
            <span class="ot-op-avatar">
              ${hudState.operatorAvatarUrl
                ? `<img src="${esc(hudState.operatorAvatarUrl)}" alt="${esc(hudState.operatorName)}" />`
                : `<span class="ot-op-initials">${esc(getOperatorInitials(hudState.operatorName))}</span>`}
            </span>
            <div class="ot-op-meta">
              <strong>${esc(hudState.operatorName)}</strong>
              <small>${esc(hudState.operatorRole)} · ${esc(hudState.operatorCallsign)}</small>
            </div>
          </button>
        </div>
      </header>

      <!-- Alerts Popover Modal -->
      ${hudState.showAlertsModal ? `
        <div class="ot-alerts-popover" id="otAlertsPopover" role="dialog" aria-modal="true">
          <div class="ot-alerts-head">
            <strong>Operational Alerts (3)</strong>
            <button type="button" id="otCloseAlertsBtn">✕</button>
          </div>
          <div class="ot-alerts-list">
            <div class="ot-alert-item is-warn">
              <span class="ot-alert-icon">⚠️</span>
              <div>
                <strong>Star Tracker Optical Drift</strong>
                <small>Azimuthal drift at +0.02° on Z-axis. Auto-calibration active.</small>
              </div>
            </div>
            <div class="ot-alert-item is-info">
              <span class="ot-alert-icon">ℹ️</span>
              <div>
                <strong>S-Band Downlink Synced</strong>
                <small>Hartebeesthoek (HRS) locked at 12.6 Mbps nominal.</small>
              </div>
            </div>
            <div class="ot-alert-item is-info">
              <span class="ot-alert-icon">🔋</span>
              <div>
                <strong>Battery Depth of Discharge</strong>
                <small>Orbital draw 14% SoC. Solar Array generating at 98%.</small>
              </div>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- Enlarged Satellite Imagery Modal -->
      ${hudState.showImageModal ? `
        <div class="ot-image-modal" id="otImageModal" role="dialog" aria-modal="true">
          <div class="ot-image-modal-card">
            <div class="ot-alerts-head">
              <strong>ORBIT-02 Live Imagery · EO-2025-0417 (${esc(hudState.imageryFilter)})</strong>
              <button type="button" id="otCloseImageModalBtn">✕</button>
            </div>
            <canvas id="otCoastlineModalCanvas" class="ot-coastline-modal-canvas"></canvas>
          </div>
        </div>
      ` : ''}

      <!-- Operator Profile, Solar Cycle & Leaderboard Drawer -->
      ${hudState.showOperatorDrawer ? `
        <div class="ot-operator-backdrop" id="otOperatorBackdrop">
          <div class="ot-operator-drawer" id="otOperatorDrawer" role="dialog" aria-modal="true" aria-label="Perfil do Operador e Ranking">
            <div class="ot-alerts-head">
              <strong>Conta do Operador &amp; Operações</strong>
              <button type="button" id="otCloseOperatorBtn" aria-label="Fechar perfil">✕</button>
            </div>
            <div class="ot-panel-tabs" style="margin-bottom:10px;">
              <button type="button" class="ot-tab-btn ${hudState.operatorDrawerTab === 'profile' ? 'active' : ''}" data-ot-optab="profile">Perfil &amp; Sistema</button>
              <button type="button" class="ot-tab-btn ${hudState.operatorDrawerTab === 'ranking' ? 'active' : ''}" data-ot-optab="ranking">Ranking de Operadores</button>
            </div>
            ${hudState.operatorDrawerTab === 'ranking' ? `
              <div class="ot-ranking-wrap">
                ${hudState.leaderboardLoading ? `<p class="ot-sim-note">Carregando ranking orbital…</p>` : `
                  <table class="ot-leaderboard-table tabular-nums">
                    <thead><tr><th>#</th><th>Operador</th><th>Callsign</th><th>Reentradas</th><th>Score</th></tr></thead>
                    <tbody>
                      ${(hudState.leaderboardRows || []).length ? hudState.leaderboardRows.map((row) => `
                        <tr class="${row.isCurrent ? 'is-me' : ''}">
                          <td>${row.rank}</td>
                          <td>${esc(row.displayName || 'Operador')}</td>
                          <td>${esc(row.callsign || 'ORBIT-OP')}</td>
                          <td>${Number(row.safeReentries || 0)}</td>
                          <td><strong>${Number(row.score || 0).toLocaleString('pt-BR')}</strong></td>
                        </tr>
                      `).join('') : `<tr><td colspan="5">Complete um voo na espaçonave para entrar no ranking.</td></tr>`}
                    </tbody>
                  </table>
                `}
                <div class="ot-op-actions">
                  <button type="button" class="ot-op-btn-secondary" id="otRefreshRankingBtn">Atualizar Ranking</button>
                </div>
              </div>
            ` : `
              <form class="ot-op-form" id="otOperatorForm">
                <div class="ot-op-cloud-row">
                  <div class="ot-op-avatar ot-op-avatar-lg">
                    ${hudState.operatorAvatarUrl
                      ? `<img src="${esc(hudState.operatorAvatarUrl)}" alt="${esc(hudState.operatorName)}" />`
                      : `<span class="ot-op-initials">${esc(getOperatorInitials(hudState.operatorName))}</span>`}
                  </div>
                  <div class="ot-op-cloud-info">
                    <strong>${esc(hudState.operatorName)}</strong>
                    <small>${window.NexusCloudSync?.getStatus?.()?.signedIn ? `Cloud ativo: ${esc(window.NexusCloudSync.getStatus().email)}` : 'Modo Cofre Local (IndexedDB)'}</small>
                  </div>
                  ${!window.NexusCloudSync?.getStatus?.()?.signedIn ? `
                    <button type="button" class="ot-op-btn-secondary" id="otGoogleLoginBtn">Entrar Google</button>
                  ` : ''}
                </div>
                <div class="ot-op-grid-2">
                  <label>Nome de Exibição
                    <input type="text" id="otInputDisplayName" maxlength="48" value="${esc(hudState.operatorName)}" />
                  </label>
                  <label>Callsign
                    <input type="text" id="otInputCallsign" maxlength="20" value="${esc(hudState.operatorCallsign)}" />
                  </label>
                </div>
                <div class="ot-op-grid-2">
                  <label>Função / Cargo
                    <input type="text" id="otInputRole" maxlength="28" value="${esc(hudState.operatorRole)}" />
                  </label>
                  <label>Unidades de Telemetria
                    <select id="otInputUnits">
                      <option value="km" ${hudState.units === 'km' ? 'selected' : ''}>Quilômetros (km / km/s)</option>
                      <option value="mi" ${hudState.units === 'mi' ? 'selected' : ''}>Milhas (mi / mi/s)</option>
                    </select>
                  </label>
                </div>
                <div class="ot-settings-card">
                  <div class="ot-settings-head">
                    <strong>Ciclo Solar Dia / Noite (Terra)</strong>
                    <label class="ot-inline-check"><input type="checkbox" id="otInputSolarAuto" ${hudState.solarCycleAuto ? 'checked' : ''} /> Automático</label>
                  </div>
                  <label class="ot-slider-row"><span>Velocidade Orbital do Sol</span><strong id="otSolarSpeedVal">${hudState.solarSpeed.toFixed(1)}x</strong>
                    <input type="range" id="otInputSolarSpeed" min="0" max="12" step="0.5" value="${hudState.solarSpeed}" />
                  </label>
                  <label class="ot-slider-row"><span>Ângulo Manual do Sol (Terminador)</span><strong id="otSolarAngleVal">${Math.round(hudState.solarAngleDeg)}°</strong>
                    <input type="range" id="otInputSolarAngle" min="0" max="360" step="2" value="${Math.round(hudState.solarAngleDeg)}" />
                  </label>
                  <label class="ot-inline-check" style="margin-top:6px;"><input type="checkbox" id="otInputSfx" ${hudState.sfxEnabled !== false ? 'checked' : ''} /> Efeitos sonoros do painel OrbitTrack</label>
                </div>
                <div class="ot-op-actions">
                  <button type="submit" class="ot-op-btn-primary">Salvar Preferências</button>
                  <button type="button" class="ot-op-btn-secondary" id="otLaunchShipFromDrawerBtn">🚀 Abrir Hangar</button>
                </div>
              </form>
            `}
          </div>
        </div>
      ` : ''}

      <!-- Desktop Main Grid -->
      <div class="ot-workspace-grid">
        <!-- Far Left Navigation Rail with crisp icons -->
        <aside class="ot-nav-rail" aria-label="OrbitTrack Menu">
          <nav class="ot-nav-list">
            ${[
              ['dashboard', 'Dashboard'],
              ['satellites', 'Satellites'],
              ['tracking', 'Tracking'],
              ['imagery', 'Imagery'],
              ['telemetry', 'Telemetry'],
              ['missions', 'Missions'],
              ['alerts', 'Alerts'],
              ['reports', 'Reports'],
              ['ranking', 'Ranking'],
              ['settings', 'Settings'],
            ].map(([id, label]) => `
              <button type="button" class="ot-nav-item ${hudState.activeNav === id ? 'active' : ''}" data-ot-nav="${id}">
                <span class="ot-nav-item-lead">
                  <span class="ot-nav-icon" aria-hidden="true">${NAV_ICONS[id] || ''}</span>
                  <span>${esc(label)}</span>
                </span>
                ${id === 'alerts' ? '<span class="ot-alert-badge">3</span>' : ''}
              </button>
            `).join('')}
          </nav>
          <div class="ot-rail-footer">
            <div class="ot-net-label">Network</div>
            <div class="ot-net-status"><span class="ot-status-dot is-up"></span> Connected</div>
            <div class="ot-gs-box">
              <svg viewBox="0 0 20 20" fill="none" stroke="#64748b" stroke-width="1.5" width="16" height="16"><path d="M5 13a7 7 0 0 1 7-7M8 13a4 4 0 0 1 4-4"/><circle cx="13" cy="13" r="1.5" fill="#38bdf8"/><path d="M10 16h6"/></svg>
              <div>
                <strong>Ground Station</strong>
                <small>Hartebeesthoek (HRS)<br>Lat 25.891° S Lon 27.660° E</small>
              </div>
            </div>
          </div>
        </aside>

        <!-- Unified Hero Mission Window (Full-Width ORBIT-02 Header + Left Orbit Cards + Center 3D Earth) -->
        <section id="otHeroWindow" class="ot-panel ot-hero-window">
          <div class="ot-sat-head">
            <div class="ot-sat-head-left">
              ${renderSatelliteThumbSvg()}
              <div>
                <div class="ot-sat-title-row">
                  <strong>${esc(sat.id)}</strong>
                  <span class="ot-op-badge">${esc(sat.status)}</span>
                </div>
                <small>${esc(sat.missionType)} · ${esc(sat.orbitType)}</small>
              </div>
            </div>
            <div class="ot-norad-meta tabular-nums">
              <span>NORAD ID: <b>${esc(sat.norad)}</b></span>
              <span>COSPAR: <b>${esc(sat.cospar)}</b></span>
              <span>Launch <b>${esc(sat.launch)}</b></span>
            </div>
          </div>

          <div class="ot-hero-body">
            <div class="ot-orbit-card ${mobileOpen === 'orbit' ? 'mobile-open' : ''}" id="otOrbitCard">
              <div class="ot-pass-box tabular-nums">
                <div class="ot-pass-row"><span>Next Pass (HRS)</span><strong id="otNextPassCountdown">${esc(formatCountdown(hudState.nextPassSec))}</strong></div>
                <div class="ot-pass-row"><span>AOS</span><strong>08:37:19 UTC</strong></div>
                <div class="ot-pass-row"><span>LOS</span><strong>08:48:02 UTC</strong></div>
                <div class="ot-pass-row"><span>Duration</span><strong>10m 43s</strong></div>
                <div class="ot-pass-row"><span>Max Elevation</span><strong>78.3°</strong></div>
              </div>

              <div class="ot-groundtrack-box">
                <div class="ot-gt-header">
                  <span class="ot-gt-radar-badge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5" stroke-opacity="0.6"/><circle cx="12" cy="12" r="2" fill="#34d399"/></svg>
                  </span>
                  <div class="ot-gt-coords tabular-nums">
                    <strong>Ground Track</strong>
                    <span>Lat ${esc(coords.latText)}<br>Lon ${esc(coords.lonText)}</span>
                  </div>
                </div>
                <svg viewBox="0 0 240 110" class="ot-world-svg" aria-label="Ground Track Orbital">
                  <rect width="240" height="110" rx="6" fill="#061224"/>
                  <path d="M18,22 L38,16 L54,22 L62,32 L46,42 L38,48 L30,44 L22,34 Z M52,18 L66,14 L72,22 L60,26 Z M46,52 L60,54 L72,66 L64,86 L54,94 L48,80 Z M104,20 L122,16 L132,24 L126,34 L108,36 L102,28 Z M106,42 L128,42 L138,54 L132,78 L120,86 L112,68 L104,54 Z M132,20 L186,16 L208,28 L200,48 L178,56 L156,50 L138,42 Z M184,72 L208,74 L210,90 L186,90 Z" fill="#17456d" stroke="#246394" stroke-width="0.65"/>
                  <path d="M 8,82 Q 72,18 136,46 T 232,26" fill="none" stroke="rgba(42,200,255,0.82)" stroke-width="1.35"/>
                  <path d="M 8,92 Q 72,28 136,56 T 232,36" fill="none" stroke="rgba(42,200,255,0.28)" stroke-width="0.9" stroke-dasharray="3 2"/>
                  <circle cx="${gTrackX.toFixed(1)}" cy="${gTrackY.toFixed(1)}" r="16" fill="rgba(42,200,255,0.14)" stroke="rgba(42,200,255,0.48)" stroke-width="0.9"/>
                  <circle cx="${gTrackX.toFixed(1)}" cy="${gTrackY.toFixed(1)}" r="3.2" fill="#34d399"/>
                </svg>
                <div class="ot-gt-legend">
                  <span><i class="dot-green"></i> Current Position</span>
                  <span><i class="dot-cyan-line"></i> Ground Track</span>
                  <span><i class="dot-ring"></i> Coverage</span>
                </div>
              </div>
              ${renderConstellationPicker()}
            </div>

            <!-- Center Transparent Window over 3D Earth + Satellite Callout -->
            <div class="ot-center-stage" id="otCenterStage">
              <svg class="ot-sat-leader-svg" id="otSatLeaderSvg" aria-hidden="true">
                <line id="otSatLeaderLine" x1="280" y1="150" x2="320" y2="128" stroke="rgba(56,189,248,0.68)" stroke-width="1.2" stroke-dasharray="2 2"/>
                <circle id="otSatLeaderDot" cx="280" cy="150" r="3" fill="#38bdf8"/>
              </svg>
              <div class="ot-sat-reticle" id="otSatReticleCard">
                <strong>${esc(sat.id)}</strong>
                <small class="tabular-nums">Alt <b id="otCalloutAlt">${esc(formatAltUnit(sat.altitudeKm))}</b><br>Vel <b id="otCalloutVel">${esc(formatVelUnit(sat.velocityKms))}</b><br>Incl <b id="otCalloutIncl">${sat.inclinationDeg}°</b></small>
              </div>
              <div class="ot-center-zoom-rail">
                <button type="button" id="immZoomInBtn" title="Aproximar globo">+</button>
                <button type="button" id="immZoomOutBtn" title="Afastar globo">−</button>
                <button type="button" id="immResetBtn" title="Centralizar câmera">⟲</button>
                <button type="button" id="immToggle2d3dBtn" title="Alternar Projeção 2D/3D">3D</button>
              </div>
            </div>
          </div>
        </section>

        <!-- Right Panel: Tabbed Telemetry + Communication -->
        <aside class="ot-right-col ${mobileOpen === 'telemetry' ? 'mobile-open' : ''}">
          <section class="ot-panel ot-telem-panel">
            <div class="ot-panel-tabs" role="tablist">
              ${[
                ['telemetry', 'Telemetry'],
                ['attitude', 'Attitude'],
                ['thermal', 'Thermal'],
                ['power', 'Power'],
                ['comm', 'Comm'],
              ].map(([id, label]) => `
                <button type="button" class="ot-tab-btn ${hudState.rightTab === id ? 'active' : ''}" data-ot-rtab="${id}">${label}</button>
              `).join('')}
            </div>
            <div class="ot-telem-body tabular-nums" id="otRightTabBody">
              ${renderRightTabContent()}
            </div>
          </section>

          <section class="ot-panel ot-comm-panel">
            <div class="ot-panel-head">
              <strong>Communication</strong>
            </div>
            <div class="ot-kv-list tabular-nums">
              <div class="ot-kv"><span>${metricIcon('comm')} Uplink</span><div class="ot-comm-val"><strong>${esc(sat.uplinkGhz)}</strong><span class="ot-pill-ok">LOCKED</span></div></div>
              <div class="ot-kv"><span>${metricIcon('comm')} Downlink</span><div class="ot-comm-val"><strong>${esc(sat.downlinkGhz)}</strong><span class="ot-pill-ok">LOCKED</span></div></div>
              <div class="ot-kv"><span>${metricIcon('comm')} Signal Strength (CN₀)</span><strong id="otCommCn0">${esc(sat.cn0)}</strong></div>
              <div class="ot-kv"><span>${metricIcon('comm')} Data Rate</span><strong id="otCommDataRate">${esc(sat.dataRate)}</strong></div>
            </div>
          </section>
        </aside>
      </div>

      <!-- Bottom 3-Column OrbitTrack Dock -->
      <footer class="ot-bottom-dock">
        <section class="ot-panel ot-dock-col ${mobileOpen === 'passes' ? 'mobile-open' : ''}">
          <div class="ot-panel-tabs">
            ${[
              ['orbit', 'Orbit'],
              ['passes', 'Passes'],
              ['tle', 'TLE'],
              ['ephemeris', 'Ephemeris'],
            ].map(([id, label]) => `
              <button type="button" class="ot-tab-btn ${hudState.bottomLeftTab === id ? 'active' : ''}" data-ot-bltab="${id}">${label}</button>
            `).join('')}
          </div>
          <div id="otBottomLeftBody">${renderBottomLeftContent()}</div>
          <div class="ot-orbital-params tabular-nums">
            <div class="ot-op-head">Orbital Parameters</div>
            <div class="ot-op-grid">
              <div><small>Semi-major axis</small><strong>${esc(sat.semiMajorKm)}</strong></div>
              <div><small>Apogee</small><strong>${esc(sat.apogeeKm)}</strong></div>
              <div><small>Perigee</small><strong>${esc(sat.perigeeKm)}</strong></div>
              <div><small>Period</small><strong>${sat.periodMin} min</strong></div>
            </div>
          </div>
        </section>

        <section class="ot-panel ot-dock-col ${mobileOpen === 'imagery' ? 'mobile-open' : ''}">
          <div class="ot-panel-tabs">
            ${[
              ['live', 'Live Imagery'],
              ['recent', 'Recent Images'],
              ['analysis', 'Analysis'],
            ].map(([id, label]) => `
              <button type="button" class="ot-tab-btn ${hudState.bottomCenterTab === id ? 'active' : ''}" data-ot-bctab="${id}">${label}</button>
            `).join('')}
          </div>
          <div id="otBottomCenterBody">${renderBottomCenterContent()}</div>
        </section>

        <section class="ot-panel ot-dock-col ${mobileOpen === 'mission' ? 'mobile-open' : ''}">
          <div class="ot-panel-head">
            <strong>Mission Status</strong>
          </div>
          <div class="ot-stepper">
            <div class="ot-step is-done"><span class="ot-step-node">✓</span><strong>Acquisition</strong><small>Completed · 08:12</small></div>
            <div class="ot-step is-done"><span class="ot-step-node">✓</span><strong>Tracking</strong><small>Completed · 08:15</small></div>
            <div class="ot-step is-active"><span class="ot-step-node">●</span><strong>Imaging</strong><small>In Progress · 08:21</small></div>
            <div class="ot-step"><span class="ot-step-node">○</span><strong>Downlink</strong><small>Pending · 08:32</small></div>
          </div>
          <div class="ot-payloads-title">Payloads &amp; Sensors</div>
          <div class="ot-payloads">
            <div class="ot-payload-row">
              <div class="ot-payload-lead">
                <span class="ot-sensor-icon" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="#38bdf8" stroke-width="1.4"><rect x="2.5" y="4.5" width="13" height="9" rx="1.6"/><circle cx="9" cy="9" r="2.5"/><path d="M6.5 4.5L7.5 3h3l1 1.5"/></svg></span>
                <div class="ot-payload-meta">
                  <span class="ot-payload-name">Optical Camera (PAN)</span>
                  <span class="ot-payload-detail">Resolution 1.2 m | FOV 12.8 km</span>
                </div>
              </div>
              <button type="button" class="ot-sensor-toggle ${hudState.sensors.pan ? 'is-active' : ''}" data-sensor="pan">${hudState.sensors.pan ? 'ACTIVE' : 'STANDBY'}</button>
            </div>
            <div class="ot-payload-row">
              <div class="ot-payload-lead">
                <span class="ot-sensor-icon" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="#38bdf8" stroke-width="1.4"><rect x="3" y="3" width="12" height="12" rx="2"/><circle cx="9" cy="9" r="3"/><path d="M9 3v2M9 13v2M3 9h2M13 9h2"/></svg></span>
                <div class="ot-payload-meta">
                  <span class="ot-payload-name">Multispectral (MS)</span>
                  <span class="ot-payload-detail">Resolution 4.0 m | FOV 38.5 km</span>
                </div>
              </div>
              <button type="button" class="ot-sensor-toggle ${hudState.sensors.ms ? 'is-active' : ''}" data-sensor="ms">${hudState.sensors.ms ? 'ACTIVE' : 'STANDBY'}</button>
            </div>
            <div class="ot-payload-row">
              <div class="ot-payload-lead">
                <span class="ot-sensor-icon" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="#38bdf8" stroke-width="1.4"><path d="M4 13a7 7 0 0 1 10-10"/><path d="M6.5 13a4.5 4.5 0 0 1 6.5-6.5"/><circle cx="11.5" cy="11.5" r="1.5" fill="#38bdf8"/></svg></span>
                <div class="ot-payload-meta">
                  <span class="ot-payload-name">SAR (Synthetic Aperture Radar)</span>
                  <span class="ot-payload-detail">Resolution 3.0 m | FOV 25.0 km</span>
                </div>
              </div>
              <button type="button" class="ot-sensor-toggle ${hudState.sensors.sar ? 'is-active' : ''}" data-sensor="sar">${hudState.sensors.sar ? 'ACTIVE' : 'STANDBY'}</button>
            </div>
          </div>
          <div class="ot-events-list tabular-nums">
            <div class="ot-events-head">
              <strong>Recent Events</strong>
              <button type="button" class="ot-view-all-link" id="otViewAllEventsBtn">View All →</button>
            </div>
            ${hudState.recentEvents.slice(0, 3).map((ev) => `
              <div class="ot-event-item"><span>${esc(ev.time)}</span><p>${esc(ev.text)}</p></div>
            `).join('')}
          </div>
        </section>
      </footer>

      <!-- Always-visible compact telemetry strip on mobile so info never disappears -->
      <div class="ot-mobile-summary tabular-nums" id="otMobileSummaryStrip" aria-live="polite">
        <div class="ot-ms-id">
          <strong id="otMsSatName">${esc(sat.id)}</strong>
          <small>${hudState.realSatSource === 'live' ? 'AO VIVO' : 'GP SEED'}</small>
        </div>
        <span><small>ALT</small><b id="otMsAlt">${esc(formatAltUnit(sat.altitudeKm))}</b></span>
        <span><small>VEL</small><b id="otMsVel">${esc(formatVelUnit(sat.velocityKms))}</b></span>
        <span><small>INC</small><b id="otMsIncl">${sat.inclinationDeg}°</b></span>
      </div>

      <!-- Mobile Compact Drawer Switcher (< 900px) -->
      <div class="ot-mobile-bar" role="toolbar" aria-label="Painéis OrbitTrack">
        ${[
          ['orbit', 'Órbita'],
          ['telemetry', 'Telemetria'],
          ['passes', 'Passes'],
          ['imagery', 'Imagery'],
          ['mission', 'Missão'],
        ].map(([id, label]) => `
          <button type="button" class="ot-mobile-btn ${mobileOpen === id ? 'active' : ''}" data-ot-mobile="${id}">${label}</button>
        `).join('')}
      </div>
    `;

    // Render coastal satellite canvas if visible
    const coastalCanvas = rootEl.querySelector('#otCoastlineCanvas');
    if (coastalCanvas) {
      drawCoastlineImagery(coastalCanvas, hudState.imageryFilter);
    }
    const modalCanvas = rootEl.querySelector('#otCoastlineModalCanvas');
    if (modalCanvas) {
      drawCoastlineImagery(modalCanvas, hudState.imageryFilter);
    }

    updateCalloutLeaderDom(hudState.satScreenPos);
    bindEvents(rootEl);
  }

  let stagePointerListener = null;

  function bindEvents(rootEl) {
    if (stagePointerListener) {
      window.removeEventListener('pointerdown', stagePointerListener, true);
      stagePointerListener = null;
    }
    stagePointerListener = (e) => {
      if (!hudState.mounted) return;
      if (!e.target?.closest?.('#centralGlobalStage')) return;
      if (e.target.closest('.exit-immersive-btn')) return;
      spawnClickReticle(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', stagePointerListener, true);

    rootEl.querySelectorAll('[data-ot-nav]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const nav = btn.dataset.otNav;
        hudState.activeNav = nav;
        if (nav === 'satellites') {
          hudState.activeSatId = hudState.activeSatId === 'ORBIT-02' ? 'NEXUS-SAT-01' : 'ORBIT-02';
          pushEvent(`Switched telemetry focus to ${hudState.activeSatId}`);
        } else if (nav === 'telemetry') {
          hudState.rightTab = 'telemetry';
        } else if (nav === 'imagery') {
          hudState.bottomCenterTab = 'live';
        } else if (nav === 'alerts') {
          hudState.showAlertsModal = !hudState.showAlertsModal;
        } else if (nav === 'ranking') {
          hudState.showOperatorDrawer = true;
          hudState.operatorDrawerTab = 'ranking';
          loadLeaderboardAsync(rootEl);
        } else if (nav === 'settings') {
          hudState.showOperatorDrawer = true;
          hudState.operatorDrawerTab = 'profile';
        }
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    rootEl.querySelectorAll('[data-ot-rtab]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        hudState.rightTab = btn.dataset.otRtab;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    rootEl.querySelectorAll('[data-ot-bltab]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        hudState.bottomLeftTab = btn.dataset.otBltab;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    rootEl.querySelectorAll('[data-ot-bctab]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        hudState.bottomCenterTab = btn.dataset.otBctab;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    rootEl.querySelectorAll('[data-ot-mobile]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const next = btn.dataset.otMobile;
        hudState.mobileDrawer = hudState.mobileDrawer === next ? '' : next;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    // RGB / IR / NDVI Filter toggle on Live Imagery
    const rgbBtn = rootEl.querySelector('#otRgbFilterBtn');
    if (rgbBtn) {
      rgbBtn.onclick = (e) => {
        e.stopPropagation();
        const order = ['RGB', 'IR', 'NDVI'];
        const next = order[(order.indexOf(hudState.imageryFilter) + 1) % order.length];
        hudState.imageryFilter = next;
        pushEvent(`Imagery spectral filter switched to ${next}`);
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    }

    // Expand Live Imagery modal
    const expandBtn = rootEl.querySelector('#otExpandImgBtn');
    if (expandBtn) {
      expandBtn.onclick = (e) => {
        e.stopPropagation();
        hudState.showImageModal = true;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    }
    const closeImgBtn = rootEl.querySelector('#otCloseImageModalBtn');
    if (closeImgBtn) {
      closeImgBtn.onclick = (e) => {
        e.stopPropagation();
        hudState.showImageModal = false;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    }

    // Sensor toggles
    rootEl.querySelectorAll('[data-sensor]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sKey = btn.dataset.sensor;
        if (sKey in hudState.sensors) {
          hudState.sensors[sKey] = !hudState.sensors[sKey];
          pushEvent(`Payload sensor ${sKey.toUpperCase()} set to ${hudState.sensors[sKey] ? 'ACTIVE' : 'STANDBY'}`);
          renderFullMarkup(rootEl);
          rootEl._onRebindCore?.();
        }
      };
    });

    // Mute / Audio toggle (persisted via NexusSpaceAudio)
    const muteBtn = rootEl.querySelector('#otMuteBtn');
    if (muteBtn) {
      muteBtn.onclick = (e) => {
        e.stopPropagation();
        root.NexusSpaceAudio?.unlock?.();
        const muted = root.NexusSpaceAudio?.toggleMute?.();
        muteBtn.innerHTML = muted ? '🔇 <span>Mudo</span>' : '🔊 <span>Som</span>';
        hudState.sfxEnabled = !muted;
      };
    }

    // Real constellation category filter chips
    rootEl.querySelectorAll('[data-ot-satcat]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        hudState.satelliteCategory = btn.dataset.otSatcat || 'all';
        root.NexusSpaceAudio?.playUiTick?.('tap');
        rootEl._onSatelliteFilter?.(hudState.satelliteCategory);
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    // Real satellite picker items
    rootEl.querySelectorAll('[data-ot-norad]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const norad = Number(btn.dataset.otNorad);
        if (!Number.isFinite(norad)) return;
        hudState.selectedNoradId = norad;
        const sel = getSelectedRealSat();
        root.NexusSpaceAudio?.playUiTick?.('lock');
        rootEl._onSatelliteSelect?.(norad);
        if (sel) pushEvent(`Rastreando ${sel.name} (NORAD ${sel.noradId})`);
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    });

    // Toggle orientation / landscape mode
    const orientBtn = rootEl.querySelector('#otToggleOrientationBtn');
    if (orientBtn) {
      orientBtn.onclick = (e) => {
        e.stopPropagation();
        hudState.forcedLandscape = !hudState.forcedLandscape;
        try {
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        } catch {}
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
        requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
      };
    }

    // Toggle fullscreen
    const fsBtn = rootEl.querySelector('#otToggleFullscreenBtn');
    if (fsBtn) {
      fsBtn.onclick = (e) => {
        e.stopPropagation();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      };
    }

    // Bell alerts popover
    const bellBtn = rootEl.querySelector('#otAlertsBellBtn');
    if (bellBtn) {
      bellBtn.onclick = (e) => {
        e.stopPropagation();
        hudState.showAlertsModal = !hudState.showAlertsModal;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    }

    const closeAlerts = rootEl.querySelector('#otCloseAlertsBtn');
    if (closeAlerts) {
      closeAlerts.onclick = (e) => {
        e.stopPropagation();
        hudState.showAlertsModal = false;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      };
    }

    // View All links
    rootEl.querySelector('#otViewAllPassesBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.bottomLeftTab = 'orbit';
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    });
    rootEl.querySelector('#otViewAllEventsBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showAlertsModal = true;
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    });

    // Global view reset
    rootEl.querySelector('#otGlobalViewBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      rootEl._onResetGlobe?.();
    });

    // 2D / 3D toggle
    rootEl.querySelector('#immToggle2d3dBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      btn.textContent = btn.textContent === '3D' ? '2D' : '3D';
      pushEvent(`Display projection switched to ${btn.textContent}`);
    });
    // Board Spacecraft CTA & Direct Surface Modes
    rootEl.querySelector('#otBoardSpacecraftBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showOperatorDrawer = false;
      hudState.showAlertsModal = false;
      rootEl._onBoardSpacecraft?.();
    });
    rootEl.querySelector('#otLaunchSasukeBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showOperatorDrawer = false;
      hudState.showAlertsModal = false;
      rootEl._onLaunchSasuke?.();
    });
    rootEl.querySelector('#otLaunchGokuBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showOperatorDrawer = false;
      hudState.showAlertsModal = false;
      rootEl._onLaunchGoku?.();
    });

    // Operator Account & Ranking Drawer
    rootEl.querySelector('#otOperatorBadge')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showAlertsModal = false;
      hudState.showOperatorDrawer = !hudState.showOperatorDrawer;
      hudState.operatorDrawerTab = 'profile';
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    });
    rootEl.querySelector('#otCloseOperatorBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showOperatorDrawer = false;
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    });
    rootEl.querySelector('#otOperatorBackdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'otOperatorBackdrop') {
        hudState.showOperatorDrawer = false;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      }
    });
    rootEl.querySelectorAll('[data-ot-optab]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        hudState.operatorDrawerTab = btn.dataset.otOptab;
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
        if (hudState.operatorDrawerTab === 'ranking') {
          loadLeaderboardAsync(rootEl);
        }
      };
    });
    rootEl.querySelector('#otRefreshRankingBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      loadLeaderboardAsync(rootEl);
    });
    rootEl.querySelector('#otLaunchShipFromDrawerBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hudState.showOperatorDrawer = false;
      renderFullMarkup(rootEl);
      rootEl._onBoardSpacecraft?.();
    });
    rootEl.querySelector('#otGoogleLoginBtn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await window.NexusCloudSync?.signInGoogle?.();
        const st = window.NexusCloudSync?.getStatus?.();
        if (st?.displayName) hudState.operatorName = st.displayName;
        pushEvent('Operator account synced with Google Cloud');
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
        loadLeaderboardAsync(rootEl);
      } catch (err) {
        pushEvent(`Cloud login error: ${err?.message || 'cancelado'}`);
      }
    });
    const speedInput = rootEl.querySelector('#otInputSolarSpeed');
    if (speedInput) {
      speedInput.oninput = () => {
        const val = Number(speedInput.value) || 0;
        hudState.solarSpeed = val;
        const lbl = rootEl.querySelector('#otSolarSpeedVal');
        if (lbl) lbl.textContent = `${val.toFixed(1)}x`;
        rootEl._onSolarCycleChange?.({ auto: hudState.solarCycleAuto, speed: val, angleRad: (hudState.solarAngleDeg * Math.PI) / 180 });
      };
    }
    const angleInput = rootEl.querySelector('#otInputSolarAngle');
    if (angleInput) {
      angleInput.oninput = () => {
        const deg = Number(angleInput.value) || 0;
        hudState.solarAngleDeg = deg;
        hudState.solarCycleAuto = false;
        const autoChk = rootEl.querySelector('#otInputSolarAuto');
        if (autoChk) autoChk.checked = false;
        const lbl = rootEl.querySelector('#otSolarAngleVal');
        if (lbl) lbl.textContent = `${Math.round(deg)}°`;
        rootEl._onSolarCycleChange?.({ auto: false, speed: hudState.solarSpeed, angleRad: (deg * Math.PI) / 180 });
      };
    }
    rootEl.querySelector('#otInputSolarAuto')?.addEventListener('change', (e) => {
      hudState.solarCycleAuto = Boolean(e.target.checked);
      rootEl._onSolarCycleChange?.({ auto: hudState.solarCycleAuto, speed: hudState.solarSpeed, angleRad: (hudState.solarAngleDeg * Math.PI) / 180 });
    });
    rootEl.querySelector('#otOperatorForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      hudState.operatorName = (rootEl.querySelector('#otInputDisplayName')?.value || '').trim() || hudState.operatorName;
      hudState.operatorCallsign = (rootEl.querySelector('#otInputCallsign')?.value || '').trim().toUpperCase() || 'ORBIT-OP';
      hudState.operatorRole = (rootEl.querySelector('#otInputRole')?.value || '').trim() || 'Flight Operator';
      hudState.units = rootEl.querySelector('#otInputUnits')?.value === 'mi' ? 'mi' : 'km';
      hudState.solarCycleAuto = Boolean(rootEl.querySelector('#otInputSolarAuto')?.checked);
      hudState.solarSpeed = Number(rootEl.querySelector('#otInputSolarSpeed')?.value ?? 1);
      hudState.solarAngleDeg = Number(rootEl.querySelector('#otInputSolarAngle')?.value ?? 36);
      hudState.sfxEnabled = Boolean(rootEl.querySelector('#otInputSfx')?.checked);
      const prefsPayload = {
        displayName: hudState.operatorName,
        callsign: hudState.operatorCallsign,
        role: hudState.operatorRole,
        units: hudState.units,
        solarCycleAuto: hudState.solarCycleAuto,
        solarSpeed: hudState.solarSpeed,
        sfxEnabled: hudState.sfxEnabled,
        avatarUrl: hudState.operatorAvatarUrl,
      };
      await window.NexusCloudSync?.saveOperatorOrbitPrefs?.(prefsPayload);
      rootEl._onSaveOperator?.(prefsPayload);
      rootEl._onSolarCycleChange?.({ auto: hudState.solarCycleAuto, speed: hudState.solarSpeed, angleRad: (hudState.solarAngleDeg * Math.PI) / 180 });
      pushEvent(`Operator profile updated: ${hudState.operatorName} (${hudState.operatorCallsign})`);
      hudState.showOperatorDrawer = false;
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    });
  }

  async function loadLeaderboardAsync(rootEl) {
    hudState.leaderboardLoading = true;
    try {
      const rows = await window.NexusCloudSync?.fetchOperatorLeaderboard?.();
      hudState.leaderboardRows = Array.isArray(rows) ? rows : [];
    } catch {
      hudState.leaderboardRows = [];
    }
    hudState.leaderboardLoading = false;
    if (hudState.mounted && hudState.showOperatorDrawer && hudState.operatorDrawerTab === 'ranking') {
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    }
  }

  function pulseDigitalFlicker(el, nextText) {
    if (!el || el.textContent === nextText) return;
    el.textContent = nextText;
    el.classList.remove('ot-val-flicker');
    void el.offsetWidth;
    el.classList.add('ot-val-flicker');
  }

  function mount(rootEl, opts = {}) {
    if (!rootEl) return;
    hudState.mounted = true;
    hudState.mobileDrawer = '';
    hudState.showAlertsModal = false;
    hudState.showImageModal = false;
    hudState.showOperatorDrawer = false;
    hudState.elapsedSec = 0;

    if (opts.operatorName) {
      const parts = String(opts.operatorName).split('·');
      hudState.operatorName = (parts[0] || 'Operador NEXUS').trim();
      hudState.operatorRole = (parts[1] || hudState.operatorRole || 'Flight Operator').trim();
    }
    if (opts.operatorCallsign) hudState.operatorCallsign = String(opts.operatorCallsign).trim();
    if (opts.operatorAvatarUrl) hudState.operatorAvatarUrl = String(opts.operatorAvatarUrl);
    if (typeof opts.realRttMs === 'number') hudState.realRttMs = opts.realRttMs;
    if (opts.onRebindCore) rootEl._onRebindCore = opts.onRebindCore;
    if (opts.onResetGlobe) rootEl._onResetGlobe = opts.onResetGlobe;
    if (opts.onBoardSpacecraft) rootEl._onBoardSpacecraft = opts.onBoardSpacecraft;
    if (opts.onLaunchSasuke) rootEl._onLaunchSasuke = opts.onLaunchSasuke;
    if (opts.onLaunchGoku) rootEl._onLaunchGoku = opts.onLaunchGoku;
    if (opts.onSolarCycleChange) rootEl._onSolarCycleChange = opts.onSolarCycleChange;
    if (opts.onSaveOperator) rootEl._onSaveOperator = opts.onSaveOperator;
    if (opts.onSatellitesLoaded) rootEl._onSatellitesLoaded = opts.onSatellitesLoaded;
    if (opts.onSatelliteSelect) rootEl._onSatelliteSelect = opts.onSatelliteSelect;
    if (opts.onSatelliteFilter) rootEl._onSatelliteFilter = opts.onSatelliteFilter;

    root.NexusSpaceAudio?.startOrbitAmbience?.();

    // Immediately push seed constellation so Earth never looks empty while CelesTrak loads
    const seedList = getCatalogCore()?.SEED_SATELLITES || [];
    if (seedList.length && !hudState.realSatellites.length) {
      hudState.realSatellites = seedList;
      rootEl._onSatellitesLoaded?.(seedList);
    }

    // Hydrate real live CelesTrak GP constellation via server proxy
    fetch('/api/satellites')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !hudState.mounted || !Array.isArray(data.satellites) || !data.satellites.length) return;
        hudState.realSatellites = data.satellites;
        hudState.realSatSource = (data.isLive || /live/i.test(String(data.source || ''))) ? 'live' : 'snapshot';
        hudState.realSatUpdatedIso = data.updatedIso || '';
        rootEl._onSatellitesLoaded?.(data.satellites);
        pushEvent(`Constelação ${hudState.realSatSource === 'live' ? 'CelesTrak AO VIVO' : 'Snapshot GP'} (${data.satellites.length} satélites)`);
        renderFullMarkup(rootEl);
        rootEl._onRebindCore?.();
      })
      .catch(() => {});

    // Hydrate saved OrbitTrack operator preferences asynchronously
    Promise.resolve(window.NexusCloudSync?.loadOperatorOrbitPrefs?.()).then((saved) => {
      if (!saved || !hudState.mounted) return;
      if (saved.displayName) hudState.operatorName = saved.displayName;
      if (saved.callsign) hudState.operatorCallsign = saved.callsign;
      if (saved.role) hudState.operatorRole = saved.role;
      if (saved.units) hudState.units = saved.units;
      if (typeof saved.solarCycleAuto === 'boolean') hudState.solarCycleAuto = saved.solarCycleAuto;
      if (Number.isFinite(saved.solarSpeed)) hudState.solarSpeed = saved.solarSpeed;
      if (typeof saved.sfxEnabled === 'boolean') hudState.sfxEnabled = saved.sfxEnabled;
      if (saved.avatarUrl) hudState.operatorAvatarUrl = saved.avatarUrl;
      rootEl._onSolarCycleChange?.({ auto: hudState.solarCycleAuto, speed: hudState.solarSpeed });
      renderFullMarkup(rootEl);
      rootEl._onRebindCore?.();
    }).catch(() => {});

    try {
      if (window.innerWidth < 768 && window.innerHeight > window.innerWidth) {
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      }
    } catch {}

    renderFullMarkup(rootEl);

    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(() => {
      if (!hudState.mounted) return;
      hudState.elapsedSec += 1;
      hudState.nextPassSec = hudState.nextPassSec > 0 ? hudState.nextPassSec - 1 : 12 * 60 + 43;
      hudState.orbitalPhase += 0.04;
      const clk = document.getElementById('otUtcClock');
      if (clk) clk.textContent = `UTC ${formatUtcNow()}`;
      const cd = document.getElementById('otNextPassCountdown');
      if (cd) cd.textContent = formatCountdown(hudState.nextPassSec);
      const coords = getLiveCoords();
      const latEl = document.getElementById('otTelemLat');
      const lonEl = document.getElementById('otTelemLon');
      if (latEl) latEl.textContent = coords.latText;
      if (lonEl) lonEl.textContent = coords.lonText;

      const sat = getCurrentSat();
      const altStr = formatAltUnit(sat.altitudeKm);
      const velStr = formatVelUnit(sat.velocityKms);
      const inclStr = `${sat.inclinationDeg}°`;
      pulseDigitalFlicker(document.getElementById('otCalloutAlt'), altStr);
      pulseDigitalFlicker(document.getElementById('otCalloutVel'), velStr);
      pulseDigitalFlicker(document.getElementById('otCalloutIncl'), inclStr);
      pulseDigitalFlicker(document.getElementById('otTelemAlt'), altStr);
      pulseDigitalFlicker(document.getElementById('otTelemVel'), velStr);
      pulseDigitalFlicker(document.getElementById('otTelemIncl'), inclStr);
      const msAlt = document.getElementById('otMsAlt');
      const msVel = document.getElementById('otMsVel');
      const msInc = document.getElementById('otMsIncl');
      if (msAlt) msAlt.textContent = altStr;
      if (msVel) msVel.textContent = velStr;
      if (msInc) msInc.textContent = inclStr;
      if (Core?.computeDynamicTelemetry) {
        const dyn = Core.computeDynamicTelemetry(sat, hudState.elapsedSec);
        pulseDigitalFlicker(document.getElementById('otCommCn0'), dyn.cn0Text);
        pulseDigitalFlicker(document.getElementById('otCommDataRate'), dyn.dataRateText);
      }
    }, 1000);
  }

  function updateSatelliteScreenPos(satPos) {
    if (!hudState.mounted || !satPos) return;
    hudState.satScreenPos = satPos;
    updateCalloutLeaderDom(satPos);
  }

  function updateRealLatency(ms) {
    if (typeof ms === 'number' && Number.isFinite(ms)) {
      hudState.realRttMs = Math.round(ms);
      const txt = `${hudState.realRttMs} ms`;
      const comm = document.getElementById('otCommRealRtt');
      const imgRtt = document.getElementById('otLiveImgRtt');
      if (comm) comm.textContent = txt;
      if (imgRtt) imgRtt.textContent = txt;
    }
  }

  function pushEvent(text) {
    const time = new Date().toISOString().slice(11, 19);
    hudState.recentEvents.unshift({ time, text });
    hudState.recentEvents = hudState.recentEvents.slice(0, 6);
  }

  function getOperatorSnapshot() {
    return {
      displayName: hudState.operatorName,
      callsign: hudState.operatorCallsign,
      role: hudState.operatorRole,
      avatarUrl: hudState.operatorAvatarUrl,
    };
  }

  function unmount() {
    hudState.mounted = false;
    hudState.showAlertsModal = false;
    hudState.showImageModal = false;
    hudState.showOperatorDrawer = false;
    hudState.forcedLandscape = false;
    document.body.classList.remove('ot-forced-landscape');
    if (stagePointerListener) {
      window.removeEventListener('pointerdown', stagePointerListener, true);
      stagePointerListener = null;
    }
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    root.NexusSpaceAudio?.stopOrbitAmbience?.();
  }

  root.NexusOrbitTrackHud = {
    mount,
    unmount,
    updateRealLatency,
    updateSatelliteScreenPos,
    getOperatorSnapshot,
    pushEvent,
    spawnClickReticle,
    playHudClickSfx,
  };
})(typeof window !== 'undefined' ? window : this);
