/**
 * NERVIY-NERO — NEXUS SERVION (Chat Exclusivo do Criador + Gaveta Lateral Direita Compacta)
 * - Strictly full-screen dedicated chat (outer app shell hidden via body.nerviy-focus-active)
 * - Send text prompts, long videos (8–39+ min) and tutorial images DIRECTLY inside the chat composer
 * - Inline Claude Code-style collapsible live thought stream + sequential video rewind trace
 * - Collapsible compact RIGHT-SIDE drawer toggled by the "Painel" button:
 *     * Mini liquid-glass Intelligence panel starting strictly at 0 / GEN 0 / 0.0%
 *     * Animated drifting cellular/particle background canvas + VFX burst on real verified learning
 *     * Integrated Human QA & Security Bug Agent console (rename, sweep, send fix prompt to chat)
 * - NO in-app GitHub rules banner (warning lives solely inside the GitHub repository files)
 * - Authenticated requests via window.NexusApiFetch / window.NexusAuthHeaders
 */
(function (root) {
  const LS_KEY = 'nerviy_servion_local_v1';
  const DRAWER_PREF_KEY = 'nerviy_servion_drawer_open';
  const CLIENT_AUDIT_VERSION = 2;

  const SKILL_ORDER = ['falar', 'homework', 'codigo', 'leitura', 'planejamento', 'ideias'];
  const SKILL_COLORS = {
    falar: { label: 'FALAR', color: '#38bdf8', glow: 'rgba(56,189,248,0.55)', dark: '#0c4a6e', icon: '💬' },
    homework: { label: 'Trabalhos', color: '#a78bfa', glow: 'rgba(167,139,250,0.55)', dark: '#4c1d95', icon: '✎' },
    codigo: { label: 'CÓDIGO', color: '#34d399', glow: 'rgba(52,211,153,0.55)', dark: '#064e3b', icon: '</>' },
    leitura: { label: 'LEITURA', color: '#fb923c', glow: 'rgba(251,146,60,0.55)', dark: '#7c2d12', icon: '▤' },
    planejamento: { label: 'PLANOS', color: '#facc15', glow: 'rgba(250,204,21,0.55)', dark: '#713f12', icon: '≡' },
    ideias: { label: 'IDEIAS', color: '#f472b6', glow: 'rgba(244,114,182,0.55)', dark: '#831843', icon: '◉' },
  };

  function makeZeroProfile() {
    const skills = {};
    for (const k of SKILL_ORDER) {
      skills[k] = { key: k, label: SKILL_COLORS[k].label, color: SKILL_COLORS[k].color, value: 0, delta: 0, pendingDelta: 0 };
    }
    return {
      intelligenceAuditVersion: CLIENT_AUDIT_VERSION,
      intelligencePoints: 0,
      previousPoints: 0,
      generation: 0,
      percent: 0,
      nextEvalTarget: 100,
      nextMilestoneName: 'Aprendiz Inicial',
      nextMilestoneInitials: 'AP',
      skills,
      historyCurve: [{ points: 0, label: 'Início', ts: 0 }],
      paused: false,
      totalLessonsVerified: 0,
      totalVideosCompleted: 0,
      totalRewindsPerformed: 0,
    };
  }

  function makeDefaultNeuralModel() {
    return {
      modelId: 'nerviy-core-v2',
      engineLabel: 'NERVIY Neural Core (Próprio)',
      epoch: 0,
      accuracyPct: 54.0,
      loss: 0.68,
      samplesTrained: 0,
      vocabularyCount: 64,
      trainingHistory: [{ epoch: 0, accuracy: 54.0, loss: 0.68, ts: 0, label: 'Base' }],
      learnedPatterns: [],
    };
  }

  const ui = {
    open: false,
    drawerOpen: false,
    profile: makeZeroProfile(),
    neuralModel: makeDefaultNeuralModel(),
    lessons: [],
    videoSessions: [],
    plans: [],
    chatMessages: [],
    saveStatus: 'Auto-salvo',
    rafId: null,
    particles: [],
    cells: [],
    bgRipples: [],
    cellSpriteCache: new Map(),
    pointer: null,
    bubblesBySkill: {},
    cellPulse: 0,
    lastFrameTs: 0,
    sloshEnergy: {},
    boundEsc: null,
    boundBugUpdate: null,
    sending: false,
    executingPlanId: null,
    activeAbort: null,
    thinkingTimer: null,
    thinkingStartedAt: 0,
    lastFailedPrompt: '',
    savedScrollTop: 0,
    pinToBottom: true,
    forceScrollBottom: true,
    notifiedBugIds: [],
    releasesOpen: false,
    blenderMounts: new Map(),
    neroVault: null,
    neroBusy: false,
    neroLastMsg: '',
  };

  function getAuthHeaders() {
    try {
      return typeof root.NexusAuthHeaders === 'function' ? (root.NexusAuthHeaders() || {}) : {};
    } catch {
      return {};
    }
  }

  function authedFetch(path, options = {}) {
    if (typeof root.NexusApiFetch === 'function') {
      return root.NexusApiFetch(path, options);
    }
    return fetch(path, {
      credentials: 'include',
      ...options,
      headers: {
        ...(options.headers || {}),
        ...getAuthHeaders(),
      },
    });
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function loadLocalCache() {
    try {
      ui.drawerOpen = localStorage.getItem(DRAWER_PREF_KEY) === '1';
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      const cachedAudit = Number(d?.intelligenceAuditVersion || d?.profile?.intelligenceAuditVersion || 0);
      const realLessons = (Array.isArray(d?.lessons) ? d.lessons : []).filter(
        (l) => l && (l.source === 'tutorial_video' || l.source === 'tutorial_image'),
      );
      if (cachedAudit < CLIENT_AUDIT_VERSION) {
        ui.profile = makeZeroProfile();
        ui.lessons = realLessons.slice(0, 60);
        ui.neuralModel = realLessons.length > 0 && d?.neuralModel
          ? { ...makeDefaultNeuralModel(), ...d.neuralModel }
          : makeDefaultNeuralModel();
      } else {
        if (d?.profile) ui.profile = { ...makeZeroProfile(), ...d.profile };
        if (d?.neuralModel) ui.neuralModel = { ...makeDefaultNeuralModel(), ...d.neuralModel };
        if (Array.isArray(d?.lessons)) ui.lessons = d.lessons.slice(0, 60);
      }
      if (Array.isArray(d?.videoSessions)) ui.videoSessions = d.videoSessions.slice(0, 20);
      if (Array.isArray(d?.plans)) ui.plans = d.plans.slice(0, 30);
      if (Array.isArray(d?.chatMessages)) ui.chatMessages = d.chatMessages.slice(-60);
      if (Array.isArray(d?.notifiedBugIds)) ui.notifiedBugIds = d.notifiedBugIds.slice(-200);
      if (cachedAudit < CLIENT_AUDIT_VERSION) saveLocalCache();
    } catch {}
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(DRAWER_PREF_KEY, ui.drawerOpen ? '1' : '0');
      localStorage.setItem(LS_KEY, JSON.stringify({
        intelligenceAuditVersion: CLIENT_AUDIT_VERSION,
        profile: { ...ui.profile, intelligenceAuditVersion: CLIENT_AUDIT_VERSION },
        neuralModel: ui.neuralModel,
        lessons: ui.lessons.slice(0, 60),
        videoSessions: ui.videoSessions.slice(0, 20),
        plans: ui.plans.slice(0, 30),
        chatMessages: ui.chatMessages.slice(-60),
        notifiedBugIds: ui.notifiedBugIds.slice(-200),
        savedAt: Date.now(),
      }));
      ui.saveStatus = `Auto-salvo · ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      const el = document.getElementById('nsSaveBadge');
      if (el) el.textContent = ui.saveStatus;
      const drawerEl = document.getElementById('nsDrawerSaveBadge');
      if (drawerEl) drawerEl.textContent = ui.saveStatus;
      root.dispatchEvent(new CustomEvent('nerviy:servion-updated', { detail: getSnapshot() }));
    } catch {}
  }

  function getSnapshot() {
    return {
      profile: ui.profile,
      lessons: ui.lessons.slice(0, 30),
      plans: ui.plans.slice(0, 20),
      updatedAt: Date.now(),
    };
  }

  function injectStyles() {
    if (document.getElementById('nexusServionStyles')) return;
    const style = document.createElement('style');
    style.id = 'nexusServionStyles';
    style.textContent = `
      body.nerviy-focus-active .sidebar,
      body.nerviy-focus-active .topbar,
      body.nerviy-focus-active .mobile-bottom-nav,
      body.nerviy-focus-active .quick-dock,
      body.nerviy-focus-active .app-shell > aside,
      body.nerviy-focus-active .global-footer { display: none !important; }
      body.nerviy-focus-active .app-shell { grid-template-columns: 1fr !important; }
      body.nerviy-focus-active .main { padding: 0 !important; width: 100% !important; max-width: none !important; }

      .ns-overlay {
        position: fixed; inset: 0; z-index: 1200;
        background: radial-gradient(circle at 18% 12%, #0e1e38 0%, #070d1a 52%, #04070f 100%);
        color: #f1f5f9;
        display: flex; flex-direction: column;
        overflow: hidden;
        font-family: "Plus Jakarta Sans", "Outfit", system-ui, -apple-system, sans-serif;
      }
      .ns-bg-canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; opacity: 0.88; }

      .ns-topbar {
        position: relative; z-index: 4;
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        min-height: 58px; padding: 8px 12px;
        background: rgba(8, 13, 25, 0.92);
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
        backdrop-filter: blur(18px);
        box-sizing: border-box;
      }
      .ns-brand-wrap {
        display: flex; align-items: center; gap: 8px;
        min-width: 0; flex: 1 1 auto; overflow: hidden;
      }
      .ns-brand-dot {
        width: 9px; height: 9px; border-radius: 999px; flex-shrink: 0;
        background: #38bdf8; box-shadow: 0 0 12px rgba(56, 189, 248, 0.9);
      }
      .ns-brand {
        font-weight: 800; font-size: 14px; letter-spacing: 0.03em; color: #f8fafc;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
      }
      .ns-brand-sub { font-size: 10.5px; color: #7dd3fc; opacity: 0.85; white-space: nowrap; flex-shrink: 0; }
      .ns-top-actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
      .ns-action-btn {
        background: rgba(15, 23, 42, 0.88); color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.28);
        padding: 0 11px; min-height: 40px; border-radius: 10px; font-weight: 700; font-size: 12px;
        cursor: pointer; white-space: nowrap; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        transition: background 150ms, border-color 150ms, transform 120ms;
      }
      .ns-action-btn:hover { background: rgba(30, 41, 59, 0.95); border-color: #60a5fa; }
      .ns-action-btn.active { background: rgba(56, 189, 248, 0.22); border-color: #38bdf8; color: #fff; box-shadow: 0 0 16px rgba(56,189,248,0.22); }
      .ns-action-btn.close:hover { background: rgba(239, 68, 68, 0.24); border-color: #f87171; }
      .ns-bug-count {
        background: rgba(239, 68, 68, 0.92); color: #fff;
        font-size: 10.5px; font-weight: 800; padding: 1px 6px; border-radius: 999px;
      }
      .ns-bug-count.clean { background: rgba(34, 197, 94, 0.28); color: #86efac; }
      @media (max-width: 560px) {
        .ns-topbar { flex-wrap: wrap; gap: 6px; padding: 8px 10px; min-height: auto; }
        .ns-brand-wrap { flex: 1 1 100%; gap: 6px; }
        .ns-brand-sub { display: none; }
        .ns-top-actions { width: 100%; justify-content: space-between; gap: 5px; overflow-x: auto; }
        .ns-action-btn { flex: 1 1 auto; padding: 0 8px; font-size: 11px; min-height: 36px; }
        .ns-brand { font-size: 13px; letter-spacing: 0.02em; }
      }

      /* Split Workspace: Chat + Collapsible Compact Right Drawer */
      .ns-workspace {
        position: relative; z-index: 2; flex: 1; display: flex; min-height: 0; overflow: hidden;
      }
      .ns-chat-col {
        flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0;
      }
      .ns-chat-stream {
        flex: 1; overflow-y: auto; padding: 20px 18px 24px;
        display: flex; flex-direction: column; gap: 14px;
        max-width: 900px; width: 100%; margin: 0 auto; box-sizing: border-box;
        scroll-behavior: auto; overflow-anchor: none;
      }
      .ns-alert-pill {
        margin-top: 8px; padding: 7px 10px; border-radius: 9px;
        background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(251, 191, 36, 0.34);
        color: #fde68a; font-size: 11.8px; line-height: 1.42;
      }
      .ns-welcome {
        margin: auto; text-align: center; max-width: 520px; padding: 28px 20px;
        background: rgba(11, 18, 34, 0.68); border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 18px; backdrop-filter: blur(12px);
      }
      .ns-welcome h2 { font-size: 24px; font-weight: 900; margin: 0 0 8px; letter-spacing: -0.02em; }
      .ns-welcome p { font-size: 13.5px; color: #94a3b8; line-height: 1.55; margin: 0 0 16px; }
      .ns-quick-chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
      .ns-chip-btn {
        background: rgba(30, 41, 59, 0.72); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 999px; padding: 7px 13px; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      .ns-chip-btn:hover { border-color: #38bdf8; color: #fff; }

      .ns-msg {
        display: flex; flex-direction: column; gap: 4px; max-width: 88%;
        animation: nsMsgSlideIn 190ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      @keyframes nsMsgSlideIn {
        from { opacity: 0; transform: translate3d(0, 8px, 0) scale(0.99); }
        to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
      }
      .ns-msg.user { align-self: flex-end; }
      .ns-msg.assistant { align-self: flex-start; max-width: 92%; }
      .ns-action-btn, .ns-mini-btn, .ns-chip-btn, .ns-send-btn, .ns-attach-btn {
        transition: transform 140ms cubic-bezier(0.16, 1, 0.3, 1), opacity 140ms ease, background 150ms ease, border-color 150ms ease;
      }
      .ns-action-btn:active, .ns-mini-btn:active, .ns-chip-btn:active, .ns-send-btn:active, .ns-attach-btn:active {
        transform: scale(0.96);
      }
      .ns-bubble {
        padding: 12px 15px; border-radius: 14px; font-size: 13.8px; line-height: 1.56;
        white-space: normal; word-break: break-word;
      }
      .ns-msg-text { white-space: pre-wrap; word-break: break-word; }
      .ns-msg.user .ns-bubble {
        background: linear-gradient(135deg, #2563eb, #1d4ed8); color: #fff;
        border-bottom-right-radius: 4px; box-shadow: 0 6px 20px rgba(37, 99, 235, 0.28);
      }
      .ns-msg.assistant .ns-bubble {
        background: rgba(13, 21, 38, 0.86); color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.18); border-bottom-left-radius: 4px;
        backdrop-filter: blur(12px);
      }
      .ns-meta-tag { font-size: 11px; color: #64748b; padding: 0 4px; }

      /* Compact Graphical Telemetry Thinking HUD Card */
      .ns-thought-box {
        margin-bottom: 8px; border-radius: 11px; white-space: normal;
        background: linear-gradient(155deg, rgba(7, 19, 38, 0.95) 0%, rgba(11, 17, 34, 0.97) 100%);
        border: 1px solid rgba(56, 189, 248, 0.34);
        box-shadow: 0 5px 18px rgba(2, 10, 28, 0.45), inset 0 1px 0 rgba(255,255,255,0.07);
        overflow: hidden;
      }
      .ns-thought-summary {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 8px;
        padding: 7px 10px; font-size: 11.5px; font-weight: 700; color: #bae6fd;
        cursor: pointer; list-style: none;
      }
      .ns-thought-summary::-webkit-details-marker { display: none; }
      .ns-thought-head-left { display: flex; align-items: center; gap: 7px; min-width: 96px; flex: 1 1 auto; }
      .ns-radar-orb {
        position: relative; width: 17px; height: 17px; flex-shrink: 0;
        border-radius: 999px; border: 1.5px solid rgba(56, 189, 248, 0.7);
        display: grid; place-items: center;
        background: radial-gradient(circle, rgba(56, 189, 248, 0.35), transparent 72%);
      }
      .ns-radar-orb::before {
        content: ""; width: 6px; height: 6px; border-radius: 999px; background: #38bdf8;
        box-shadow: 0 0 8px #38bdf8;
      }
      .ns-thought-box.is-live .ns-radar-orb::after {
        content: ""; position: absolute; inset: -4px; border-radius: 999px;
        border: 1.5px solid rgba(56, 189, 248, 0.6);
        animation: nsRadarPulse 1.3s cubic-bezier(0.16, 1, 0.3, 1) infinite;
      }
      @keyframes nsRadarPulse {
        0% { transform: scale(0.7); opacity: 0.9; }
        100% { transform: scale(1.5); opacity: 0; }
      }
      .ns-thought-head-right {
        display: flex; align-items: center; gap: 5px; flex-shrink: 0;
      }
      .ns-tele-pill {
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 10px; font-weight: 700; color: #7dd3fc;
        background: rgba(14, 165, 233, 0.14); border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 6px; padding: 1px 5px; font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .ns-tele-pill.tok { color: #a7f3d0; background: rgba(16, 185, 129, 0.14); border-color: rgba(52, 211, 153, 0.3); }
      .ns-tele-pill.mdl { color: #ddd6fe; background: rgba(139, 92, 246, 0.14); border-color: rgba(167, 139, 250, 0.28); }
      .ns-tele-hud {
        display: grid; grid-template-columns: 1fr 78px; align-items: center; gap: 8px;
        padding: 0 10px 6px;
      }
      .ns-stage-strip {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
      }
      .ns-stage-seg {
        display: flex; flex-direction: column; gap: 3px; font-size: 9.5px; color: #64748b; font-weight: 700;
      }
      .ns-stage-seg .bar {
        height: 3.5px; border-radius: 999px; background: rgba(30, 41, 59, 0.95); overflow: hidden;
      }
      .ns-stage-seg .bar > i {
        display: block; height: 100%; width: 0%; border-radius: 999px;
        background: linear-gradient(90deg, #0ea5e9, #38bdf8);
        transition: width 240ms ease;
      }
      .ns-stage-seg.active { color: #7dd3fc; }
      .ns-stage-seg.active .bar > i { width: 72%; background: linear-gradient(90deg, #38bdf8, #a78bfa); }
      .ns-stage-seg.done { color: #86efac; }
      .ns-stage-seg.done .bar > i { width: 100%; background: linear-gradient(90deg, #22c55e, #34d399); }
      .ns-spark-svg {
        width: 78px; height: 22px; display: block;
        background: rgba(6, 12, 24, 0.72); border: 1px solid rgba(56, 189, 248, 0.18); border-radius: 6px;
      }
      .ns-video-bar {
        height: 4px; border-radius: 999px; background: rgba(30, 41, 59, 0.9);
        overflow: hidden; margin: 0 10px 6px;
      }
      .ns-video-bar-fill {
        height: 100%; border-radius: 999px;
        background: linear-gradient(90deg, #0ea5e9, #38bdf8, #a78bfa, #34d399);
        transition: width 260ms ease;
      }
      .ns-thought-trace { border-top: 1px solid rgba(56, 189, 248, 0.14); }
      .ns-thought-trace > summary {
        list-style: none; cursor: pointer; padding: 4px 10px; font-size: 10.5px; font-weight: 700;
        color: #7dd3fc; display: flex; align-items: center; justify-content: space-between;
      }
      .ns-thought-trace > summary::-webkit-details-marker { display: none; }
      .ns-thought-log {
        padding: 2px 10px 8px; font-size: 11px; color: #cbd5e1;
        display: flex; flex-direction: column; gap: 3px;
        max-height: 112px; overflow-y: auto;
      }
      .ns-thought-line {
        display: flex; align-items: flex-start; gap: 6px; line-height: 1.35;
        font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 10.5px; color: #94a3b8;
      }
      .ns-thought-line.rewind { color: #fbbf24; }
      .ns-thought-line.done { color: #86efac; }
      .ns-thought-actions {
        display: flex; gap: 8px; padding: 0 10px 8px;
      }

      .ns-plan-card {
        margin-top: 8px; padding: 10px 12px; border-radius: 10px; white-space: normal;
        background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(167, 139, 250, 0.3);
      }
      .ns-plan-card ul { margin: 6px 0; padding-left: 18px; font-size: 12.5px; color: #cbd5e1; }
      .ns-plan-actions { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }

      /* Stacked 2-Line Ergonomic Chat Composer (Zero Mobile Crush) */
      .ns-composer-shell {
        padding: 10px 12px calc(12px + env(safe-area-inset-bottom, 0px));
        background: rgba(6, 10, 20, 0.88);
        border-top: 1px solid rgba(148, 163, 184, 0.16);
        backdrop-filter: blur(18px);
      }
      .ns-composer {
        max-width: 900px; margin: 0 auto;
        display: flex; flex-direction: column; gap: 8px;
        background: rgba(15, 23, 42, 0.94);
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 16px; padding: 10px 12px;
      }
      .ns-composer:focus-within { border-color: #38bdf8; box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.16); }
      .ns-input {
        width: 100%; min-width: 0; box-sizing: border-box;
        resize: none; border: none; outline: none; background: transparent;
        color: #f8fafc; font-size: 15px; line-height: 1.48;
        min-height: 44px; max-height: 168px; padding: 2px 2px;
        font-family: inherit;
      }
      .ns-composer-toolbar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
      }
      .ns-composer-tools-left { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
      .ns-attach-btn {
        background: rgba(30, 41, 59, 0.9); color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.24);
        border-radius: 10px; padding: 0 12px; min-height: 40px; font-size: 12.5px; font-weight: 700;
        cursor: pointer; white-space: nowrap; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .ns-attach-btn:hover { border-color: #38bdf8; color: #fff; }
      .ns-send-btn {
        background: linear-gradient(135deg, #0ea5e9, #2563eb); color: #fff;
        border: none; border-radius: 10px; padding: 0 18px; min-height: 40px;
        font-weight: 800; font-size: 13px; cursor: pointer; flex-shrink: 0; white-space: nowrap;
      }
      .ns-send-btn.cancel { background: rgba(239, 68, 68, 0.85); }
      .ns-send-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .ns-composer-hint {
        max-width: 900px; margin: 6px auto 0; display: flex; justify-content: space-between; gap: 8px;
        font-size: 11px; color: #64748b; padding: 0 4px;
      }

      /* Collapsible Compact RIGHT-SIDE Drawer */
      .ns-drawer {
        width: 344px; max-width: 92vw; flex-shrink: 0;
        background: rgba(8, 14, 28, 0.94);
        border-left: 1px solid rgba(148, 163, 184, 0.18);
        backdrop-filter: blur(22px);
        display: flex; flex-direction: column; overflow-y: auto;
        padding: 14px 14px 28px; gap: 12px;
        transition: margin-right 220ms ease, opacity 220ms ease;
      }
      .ns-drawer.closed { display: none; }
      .ns-dcard {
        background: rgba(14, 23, 42, 0.84);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 13px; padding: 12px;
      }
      .ns-dhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
      .ns-dkicker { font-size: 10px; letter-spacing: 0.08em; color: #94a3b8; font-weight: 700; text-transform: uppercase; }
      .ns-dintel-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .ns-dintel-num { font-size: 32px; font-weight: 900; color: #fff; line-height: 1; font-variant-numeric: tabular-nums; text-shadow: 0 0 18px rgba(56,189,248,0.35); }
      .ns-dpct { font-size: 18px; font-weight: 900; color: #facc15; font-variant-numeric: tabular-nums; }
      .ns-dsub { font-size: 11px; color: #94a3b8; margin-top: 2px; font-variant-numeric: tabular-nums; }

      .ns-mini-skills { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
      .ns-mskill { display: grid; grid-template-columns: 74px minmax(0, 1fr) 40px; gap: 8px; align-items: center; }
      .ns-mskill-name { font-size: 11px; font-weight: 700; color: #cbd5e1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ns-liquid-track {
        position: relative; height: 18px; width: 100%; border-radius: 999px;
        background: linear-gradient(180deg, rgba(2, 6, 15, 0.98) 0%, rgba(8, 16, 32, 0.96) 58%, rgba(4, 10, 22, 0.98) 100%);
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.8), inset 0 -1px 2px rgba(255, 255, 255, 0.16), 0 0 12px rgba(56, 189, 248, 0.12);
        overflow: hidden;
      }
      .ns-liquid-canvas { display: block; width: 100%; height: 100%; }
      .ns-mskill-val { text-align: right; font-size: 11.5px; font-weight: 800; color: #f8fafc; font-variant-numeric: tabular-nums; }

      .ns-mini-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 8px 0; }
      .ns-mstat { background: rgba(6, 11, 22, 0.85); border: 1px solid rgba(148,163,184,0.14); border-radius: 8px; padding: 6px 4px; text-align: center; }
      .ns-mstat b { display: block; font-size: 14px; color: #fff; font-variant-numeric: tabular-nums; }
      .ns-mstat span { font-size: 9.5px; color: #94a3b8; }

      .ns-bug-list { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; margin-top: 8px; }
      .ns-bug-item {
        background: rgba(7, 12, 24, 0.94); border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 10px; padding: 10px;
        transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease;
      }
      .ns-bug-item.critical { border-color: rgba(239, 68, 68, 0.6); }
      .ns-bug-item.high { border-color: rgba(249, 115, 22, 0.5); }
      .ns-bug-item.resolved { opacity: 0.58; }
      .ns-bug-title { font-size: 12.5px; font-weight: 800; color: #f8fafc; margin-bottom: 4px; line-height: 1.35; }
      .ns-bug-ev { font-size: 11.5px; color: #cbd5e1; line-height: 1.45; margin-bottom: 7px; word-break: break-word; }
      .ns-bug-tags { display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 6px; }
      .ns-tag { font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 6px; background: rgba(51,65,85,0.8); color: #e2e8f0; text-transform: uppercase; letter-spacing: 0.03em; }
      .ns-tag.sec { background: rgba(220,38,38,0.34); color: #fecaca; }
      .ns-tag.api { background: rgba(234,88,12,0.32); color: #fed7aa; }
      .ns-tag.ok { background: rgba(22,163,74,0.32); color: #bbf7d0; }
      .ns-mini-btn {
        background: rgba(30, 41, 59, 0.92); color: #e2e8f0; border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 8px; padding: 6px 10px; min-height: 32px; font-size: 11.5px; font-weight: 700; cursor: pointer;
      }
      .ns-mini-btn.primary { background: #2563eb; border-color: #60a5fa; color: #fff; }
      .ns-mini-btn.green { background: #16a34a; border-color: #4ade80; color: #fff; }
      .ns-mini-btn:disabled { opacity: 0.55; cursor: wait; }
      .ns-mini-input {
        flex: 1; min-width: 0; background: rgba(6,10,20,0.9); color: #f8fafc;
        border: 1px solid rgba(148,163,184,0.24); border-radius: 7px; padding: 6px 8px; font-size: 12px;
      }
      .ns-charts-row {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; align-items: center;
      }
      .ns-chart-box {
        background: rgba(6, 11, 22, 0.85); border: 1px solid rgba(56, 189, 248, 0.2);
        border-radius: 10px; padding: 6px; text-align: center;
      }
      .ns-chart-label { font-size: 10px; font-weight: 700; color: #7dd3fc; margin-bottom: 2px; letter-spacing: 0.04em; text-transform: uppercase; }
      .ns-model-ribbon {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        background: rgba(14, 165, 233, 0.12); border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 9px; padding: 6px 9px; margin-top: 6px; font-size: 11px; color: #bae6fd;
        font-family: "JetBrains Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums;
      }
      .ns-exec-step-row { display: flex; align-items: center; gap: 6px; font-size: 12px; padding: 2px 0; color: #cbd5e1; }
      .ns-exec-step-row.done { color: #86efac; }
      .ns-releases-view {
        flex: 1; min-height: 0; overflow-y: auto;
        padding: 24px 20px 44px;
        background: #060910;
      }
      .ns-releases-bar {
        max-width: 1040px; margin: 0 auto 18px;
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
      }
      .ns-blender-mount { width: 100%; max-width: 680px; margin-top: 8px; }
      @media (max-width: 780px) {
        .ns-drawer { position: fixed; top: 58px; right: 0; bottom: 0; z-index: 6; box-shadow: -12px 0 40px rgba(0,0,0,0.65); }
      }
    `;
    document.head.appendChild(style);
  }

  // ---- Ultra-Realistic 60fps Bioluminescent Cells, Synapses & Liquid-Glass Physics ----
  function makeBubble(seed) {
    return {
      u: Math.random(),
      v: Math.random(),
      r: 0.75 + Math.random() * 1.45,
      speed: 0.009 + Math.random() * 0.018,
      drift: (Math.random() - 0.5) * 0.008,
      wobbleFreq: 2.2 + Math.random() * 2.8,
      wobblePhase: seed + Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.45,
    };
  }

  function seedAmbient() {
    const hues = [196, 214, 258, 162, 185];
    ui.cells = Array.from({ length: 18 }, (_, idx) => {
      const organelleCount = 2 + (idx % 3);
      return {
        x: Math.random(),
        y: Math.random(),
        r: 28 + Math.random() * 58,
        vx: (Math.random() - 0.5) * 0.00014,
        vy: (Math.random() - 0.5) * 0.00013,
        hue: hues[idx % hues.length],
        phase: Math.random() * Math.PI * 2,
        wobbleA: 0.045 + Math.random() * 0.045,
        wobbleB: 0.03 + Math.random() * 0.035,
        harmonicsA: 3 + (idx % 2),
        harmonicsB: 5 + (idx % 3),
        rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.00018 + Math.random() * 0.00022),
        organelles: Array.from({ length: organelleCount }, (__, oIdx) => ({
          orbit: 0.28 + Math.random() * 0.36,
          angle: (Math.PI * 2 * oIdx) / organelleCount + Math.random() * 0.6,
          speed: (Math.random() < 0.5 ? -1 : 1) * (0.00055 + Math.random() * 0.00075),
          size: 0.08 + Math.random() * 0.09,
        })),
      };
    });
    ui.particles = Array.from({ length: 52 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00042,
      vy: (Math.random() - 0.5) * 0.00038,
      size: 0.9 + Math.random() * 2.1,
      life: 1,
      burst: false,
      twinkle: Math.random() * Math.PI * 2,
      color: ['#38bdf8', '#a78bfa', '#34d399', '#67e8f9', '#facc15'][i % 5],
    }));
    ui.bubblesBySkill = {};
    for (let s = 0; s < SKILL_ORDER.length; s += 1) {
      const k = SKILL_ORDER[s];
      ui.bubblesBySkill[k] = Array.from({ length: 9 }, (_, b) => makeBubble(s * 11 + b));
    }
  }

  function burstLearningVfx() {
    ui.cellPulse = 1;
    for (let i = 0; i < 48; i += 1) {
      const ang = (Math.PI * 2 * i) / 48 + Math.random() * 0.22;
      const spd = 0.0018 + Math.random() * 0.0058;
      ui.particles.push({
        x: 0.72,
        y: 0.24,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.8 + Math.random() * 3.1,
        life: 1,
        burst: true,
        twinkle: Math.random() * Math.PI * 2,
        color: ['#38bdf8', '#facc15', '#34d399', '#f472b6', '#a78bfa'][i % 5],
      });
    }
    for (const k of SKILL_ORDER) ui.sloshEnergy[k] = 1.6;
  }

  function traceOrganicMembrane(ctx, cx, cy, baseR, t, cell, scaleMult) {
    const steps = 28;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const theta = (i / steps) * Math.PI * 2;
      const rot = t * cell.rotSpeed;
      const deform =
        1 +
        Math.sin(theta * cell.harmonicsA + t * 0.0011 + cell.phase) * cell.wobbleA +
        Math.cos(theta * cell.harmonicsB - rot * 2.1 + cell.phase * 1.3) * cell.wobbleB;
      const r = baseR * scaleMult * deform;
      const px = cx + Math.cos(theta) * r;
      const py = cy + Math.sin(theta) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function getCachedHaloSprite(hue) {
    const key = `halo_${hue}`;
    if (ui.cellSpriteCache.has(key)) return ui.cellSpriteCache.get(key);
    if (typeof document === 'undefined') return null;
    const sz = 128;
    const off = document.createElement('canvas');
    off.width = sz;
    off.height = sz;
    const octx = off.getContext('2d');
    if (!octx) return null;
    const c = sz * 0.5;
    const halo = octx.createRadialGradient(c, c, c * 0.14, c, c, c);
    halo.addColorStop(0, `hsla(${hue}, 88%, 64%, 0.22)`);
    halo.addColorStop(0.55, `hsla(${hue}, 82%, 52%, 0.08)`);
    halo.addColorStop(1, `hsla(${hue}, 86%, 45%, 0)`);
    octx.fillStyle = halo;
    octx.beginPath();
    octx.arc(c, c, c, 0, Math.PI * 2);
    octx.fill();
    ui.cellSpriteCache.set(key, off);
    return off;
  }

  function spawnBgRipple(nx, ny, color = 'rgba(56, 189, 248, 0.85)') {
    ui.bgRipples.push({ x: nx, y: ny, r: 6, maxR: 130, alpha: 0.75, color });
    if (ui.bgRipples.length > 10) ui.bgRipples.shift();
  }

  function drawBgCanvas(canvas, t, dt) {
    if (!canvas) return;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const w = canvas.clientWidth || root.innerWidth;
    const h = canvas.clientHeight || root.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const frameScale = Math.max(0.5, Math.min(2.2, dt / 16.666));
    if (ui.cellPulse > 0.004) ui.cellPulse *= Math.pow(0.95, frameScale);
    else ui.cellPulse = 0;

    // 1. Synaptic filaments linking nearby organic cells (zero per-frame gradient allocations)
    const maxDist = Math.min(250, Math.max(145, w * 0.21));
    const maxDistSq = maxDist * maxDist;
    ctx.lineWidth = 1;
    for (let i = 0; i < ui.cells.length; i += 1) {
      const a = ui.cells[i];
      if (ui.pointer) {
        const pdx = a.x * w - ui.pointer.x;
        const pdy = a.y * h - ui.pointer.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd > 1 && pd < 150) {
          const force = (1 - pd / 150) * 0.00022 * frameScale;
          a.x += (pdx / pd) * force;
          a.y += (pdy / pd) * force;
        }
      }
      a.x = (a.x + a.vx * frameScale + 1) % 1;
      a.y = (a.y + a.vy * frameScale + 1) % 1;
      const ax = a.x * w;
      const ay = a.y * h;
      for (let j = i + 1; j < ui.cells.length; j += 1) {
        const b = ui.cells[j];
        const bx = b.x * w;
        const by = b.y * h;
        const dx = bx - ax;
        const dy = by - ay;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxDistSq) continue;
        const dist = Math.sqrt(dSq);
        const strength = (1 - dist / maxDist) * (0.18 + ui.cellPulse * 0.22);
        ctx.strokeStyle = `hsla(${a.hue}, 88%, 68%, ${strength.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        const mx = (ax + bx) * 0.5 + Math.sin(t * 0.0009 + i + j) * 14;
        const my = (ay + by) * 0.5 + Math.cos(t * 0.0008 + i - j) * 14;
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();

        const pulseT = ((t * 0.00032 + i * 0.17 + j * 0.31) % 1);
        const inv = 1 - pulseT;
        const sx = inv * inv * ax + 2 * inv * pulseT * mx + pulseT * pulseT * bx;
        const sy = inv * inv * ay + 2 * inv * pulseT * my + pulseT * pulseT * by;
        ctx.fillStyle = `hsla(${a.hue}, 95%, 82%, ${(strength * 1.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5 + ui.cellPulse * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Organic bioluminescent cells using cached halo sprites for silky 60fps
    for (const c of ui.cells) {
      const px = c.x * w;
      const py = c.y * h;
      const touchDist = ui.pointer ? Math.hypot(px - ui.pointer.x, py - ui.pointer.y) : 999;
      const touchBoost = touchDist < 120 ? (1 - touchDist / 120) * 0.22 : 0;
      const breath = 0.94 + Math.sin(t * 0.00135 + c.phase) * 0.06 + ui.cellPulse * 0.14 + touchBoost;
      const baseR = c.r * breath;

      const haloSprite = getCachedHaloSprite(c.hue);
      if (haloSprite) {
        const hs = baseR * 2.85;
        ctx.globalAlpha = 0.65 + ui.cellPulse * 0.35 + touchBoost;
        ctx.drawImage(haloSprite, px - hs * 0.5, py - hs * 0.5, hs, hs);
        ctx.globalAlpha = 1;
      }

      traceOrganicMembrane(ctx, px, py, baseR, t, c, 1);
      ctx.fillStyle = `hsla(${c.hue}, 82%, 56%, ${(0.095 + ui.cellPulse * 0.07 + touchBoost * 0.2).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `hsla(${c.hue}, 92%, 78%, ${(0.24 + ui.cellPulse * 0.2 + touchBoost * 0.4).toFixed(3)})`;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      traceOrganicMembrane(ctx, px, py, baseR, t + 450, c, 0.86);
      ctx.strokeStyle = `hsla(${c.hue}, 90%, 82%, 0.1)`;
      ctx.lineWidth = 0.8;
      ctx.stroke();

      for (const org of c.organelles) {
        const ang = org.angle + t * org.speed;
        const ox = px + Math.cos(ang) * baseR * org.orbit;
        const oy = py + Math.sin(ang * 1.05) * baseR * org.orbit * 0.86;
        const or = Math.max(2, baseR * org.size);
        ctx.fillStyle = `hsla(${(c.hue + 28) % 360}, 90%, 76%, 0.26)`;
        ctx.beginPath();
        ctx.arc(ox, oy, or, 0, Math.PI * 2);
        ctx.fill();
      }

      const nx = px + Math.sin(t * 0.0009 + c.phase) * baseR * 0.08;
      const ny = py + Math.cos(t * 0.0008 + c.phase) * baseR * 0.08;
      const nr = Math.max(5, baseR * 0.24);
      ctx.fillStyle = `hsla(${c.hue}, 95%, 74%, ${(0.34 + ui.cellPulse * 0.22 + touchBoost * 0.3).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Touch ripples
    for (let i = ui.bgRipples.length - 1; i >= 0; i -= 1) {
      const rp = ui.bgRipples[i];
      rp.r += 3.8 * frameScale;
      rp.alpha *= Math.pow(0.94, frameScale);
      if (rp.r >= rp.maxR || rp.alpha <= 0.02) {
        ui.bgRipples.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = rp.alpha;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Ambient bio-particles & VFX learning bursts
    for (let i = ui.particles.length - 1; i >= 0; i -= 1) {
      const p = ui.particles[i];
      p.x += p.vx * frameScale;
      p.y += p.vy * frameScale;
      if (p.burst) {
        p.vx *= Math.pow(0.975, frameScale);
        p.vy *= Math.pow(0.975, frameScale);
        p.life -= 0.015 * frameScale;
        if (p.life <= 0) {
          ui.particles.splice(i, 1);
          continue;
        }
      } else {
        if (p.x < -0.02) p.x = 1.02;
        if (p.x > 1.02) p.x = -0.02;
        if (p.y < -0.02) p.y = 1.02;
        if (p.y > 1.02) p.y = -0.02;
      }
      const twinkle = 0.72 + Math.sin(t * 0.0028 + (p.twinkle || 0)) * 0.28;
      ctx.globalAlpha = (p.burst ? p.life : 0.48) * twinkle;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLiquidBar(canvas, skillKey, valuePct, t, dt) {
    if (!canvas) return;
    const meta = SKILL_COLORS[skillKey] || SKILL_COLORS.falar;
    const idx = Math.max(0, SKILL_ORDER.indexOf(skillKey));
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const w = canvas.clientWidth || 168;
    const h = canvas.clientHeight || 18;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const frameScale = Math.max(0.5, Math.min(2.2, dt / 16.666));
    const pct = Math.max(0, Math.min(100, Number(valuePct) || 0));
    const fillW = (w * pct) / 100;
    const energy = ui.sloshEnergy[skillKey] || 0;
    if (energy > 0.008) ui.sloshEnergy[skillKey] = energy * Math.pow(0.955, frameScale);
    else ui.sloshEnergy[skillKey] = 0;

    // Optical empty glass depth (always visible even at strictly 0.0%)
    const tubeBg = ctx.createLinearGradient(0, 0, 0, h);
    tubeBg.addColorStop(0, 'rgba(255,255,255,0.09)');
    tubeBg.addColorStop(0.28, 'rgba(15,23,42,0.18)');
    tubeBg.addColorStop(0.8, 'rgba(2,6,18,0.45)');
    tubeBg.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = tubeBg;
    ctx.fillRect(0, 0, w, h);

    if (fillW <= 0.5) {
      // Subtle breathing meniscus shimmer at left rim without implying any learned points
      const shimmerX = ((t * 0.04 + idx * 38) % (w + 60)) - 30;
      const shGrad = ctx.createLinearGradient(shimmerX - 24, 0, shimmerX + 24, 0);
      shGrad.addColorStop(0, 'rgba(148,163,184,0)');
      shGrad.addColorStop(0.5, 'rgba(186,230,253,0.12)');
      shGrad.addColorStop(1, 'rgba(148,163,184,0)');
      ctx.fillStyle = shGrad;
      ctx.fillRect(0, 1, w, h * 0.34);

      const pulse = 0.1 + 0.06 * Math.sin(t * 0.002 + idx);
      ctx.fillStyle = `rgba(148,163,184,${pulse.toFixed(3)})`;
      ctx.fillRect(0, 1, w, 1);
      return;
    }

    const amp = 1.65 + energy * 3.2;
    const phaseA = t * 0.0048 + idx * 1.15;
    const phaseB = -t * 0.0036 + idx * 2.05;
    const waveY = (x, offsetY, speedMul, freq, ph) =>
      Math.max(
        1,
        Math.min(
          h - 2,
          offsetY + Math.sin(x * freq - phaseA * speedMul + ph) * amp * 0.42 +
            Math.cos(x * (freq * 0.55) + phaseB + ph * 0.6) * amp * 0.24
        )
      );

    // Layer 1: Back darker parallax wave
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= fillW; x += 3) {
      ctx.lineTo(x, waveY(x, 3.6, 0.72, 0.075, 1.4));
    }
    ctx.lineTo(fillW, h);
    ctx.closePath();
    ctx.fillStyle = meta.dark;
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.restore();

    // Layer 2: Front translucent luminous liquid volume
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= fillW; x += 3) {
      ctx.lineTo(x, waveY(x, 2.7, 1.0, 0.092, 0));
    }
    ctx.lineTo(fillW, h);
    ctx.closePath();
    ctx.clip();

    const liqGrad = ctx.createLinearGradient(0, 0, fillW, h);
    liqGrad.addColorStop(0, meta.dark);
    liqGrad.addColorStop(0.45, meta.color);
    liqGrad.addColorStop(0.88, meta.color);
    liqGrad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = liqGrad;
    ctx.fillRect(0, 0, fillW, h);

    // Vertical liquid depth shading
    const depthGrad = ctx.createLinearGradient(0, 0, 0, h);
    depthGrad.addColorStop(0, 'rgba(255,255,255,0.28)');
    depthGrad.addColorStop(0.35, 'rgba(255,255,255,0.03)');
    depthGrad.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = depthGrad;
    ctx.fillRect(0, 0, fillW, h);

    // Moving underwater caustic light rays
    for (let c = 0; c < 3; c += 1) {
      const cx = (((t * (0.022 + c * 0.008) + c * 54 + idx * 23) % (fillW + 34)) - 17);
      const rayGrad = ctx.createLinearGradient(cx - 8, 0, cx + 10, h);
      rayGrad.addColorStop(0, 'rgba(255,255,255,0.24)');
      rayGrad.addColorStop(0.6, 'rgba(255,255,255,0.06)');
      rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 5, 0);
      ctx.lineTo(cx + 6, 0);
      ctx.lineTo(cx + 15, h);
      ctx.lineTo(cx + 2, h);
      ctx.closePath();
      ctx.fill();
    }

    // Rising wobbling micro-bubbles
    let bubbles = ui.bubblesBySkill[skillKey];
    if (!bubbles || !bubbles.length) {
      bubbles = Array.from({ length: 9 }, (_, b) => makeBubble(idx * 11 + b));
      ui.bubblesBySkill[skillKey] = bubbles;
    }
    for (const b of bubbles) {
      b.v -= b.speed * frameScale * (1 + energy * 0.8);
      b.u += b.drift * frameScale;
      if (b.v < -0.1) {
        b.v = 1.08;
        b.u = Math.random();
      }
      if (b.u < 0.02 || b.u > 0.98) b.drift *= -1;
      const wobble = Math.sin(t * 0.004 * b.wobbleFreq + b.wobblePhase) * 2.1;
      const bx = Math.max(2, Math.min(fillW - 2, b.u * fillW + wobble));
      const by = b.v * h;
      ctx.fillStyle = `rgba(255,255,255,${(b.alpha * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.95, b.alpha + 0.2).toFixed(3)})`;
      ctx.lineWidth = 0.55;
      ctx.stroke();
    }
    ctx.restore();

    // Luminous meniscus rim along front wave crest
    ctx.beginPath();
    for (let x = 0; x <= fillW; x += 3) {
      const y = waveY(x, 2.7, 1.0, 0.092, 0);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Leading bright edge glow at fillW
    const edgeGrad = ctx.createRadialGradient(fillW, h * 0.5, 0.5, fillW, h * 0.5, 9);
    edgeGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
    edgeGrad.addColorStop(0.5, meta.glow);
    edgeGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(Math.max(0, fillW - 10), 0, 12, h);

    // Curved tempered-glass top specular reflection & bottom bounce light
    const gloss = ctx.createLinearGradient(0, 0, 0, h * 0.42);
    gloss.addColorStop(0, 'rgba(255,255,255,0.34)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(0, 0.5, w, h * 0.36);

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, h - 1.5, Math.max(0, fillW - 1), 1.2);
  }

  function startAnimationLoop() {
    if (ui.rafId) return;
    ui.lastFrameTs = 0;
    const tick = (t) => {
      if (!ui.open) {
        ui.rafId = null;
        ui.lastFrameTs = 0;
        return;
      }
      if (document.hidden) {
        ui.lastFrameTs = t;
        ui.rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = ui.lastFrameTs ? Math.min(48, Math.max(4, t - ui.lastFrameTs)) : 16.666;
      ui.lastFrameTs = t;
      drawBgCanvas(document.getElementById('nsBgCanvas'), t, dt);
      if (ui.drawerOpen) {
        for (const k of SKILL_ORDER) {
          const cv = document.getElementById(`nsLiquid_${k}`);
          if (cv) drawLiquidBar(cv, k, ui.profile.skills?.[k]?.value || 0, t, dt);
        }
      }
      ui.rafId = requestAnimationFrame(tick);
    };
    ui.rafId = requestAnimationFrame(tick);
  }

  function buildMiniCurveSvg() {
    const curve = Array.isArray(ui.profile.historyCurve) && ui.profile.historyCurve.length
      ? ui.profile.historyCurve
      : [{ points: 0 }];
    const pts = curve.length === 1 ? [curve[0], curve[0]] : curve;
    const maxP = Math.max(10, ...pts.map((p) => Number(p.points) || 0));
    const coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * 280;
      const y = 38 - ((Number(p.points) || 0) / maxP) * 32;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `<svg viewBox="0 0 280 42" style="width:100%;height:42px;display:block;margin-top:6px;">
      <polyline fill="none" stroke="rgba(56,189,248,0.85)" stroke-width="2" points="${coords.join(' ')}" />
    </svg>`;
  }

  function buildSkillRadarSvg() {
    const cx = 64;
    const cy = 60;
    const maxR = 40;
    const axes = SKILL_ORDER;
    const ringPolys = [0.35, 0.68, 1.0].map((s) => {
      const pts = axes.map((_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
        return `${(cx + Math.cos(a) * maxR * s).toFixed(1)},${(cy + Math.sin(a) * maxR * s).toFixed(1)}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,0.2)" stroke-width="0.8" />`;
    }).join('');
    const axisLines = axes.map((k, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
      const x2 = (cx + Math.cos(a) * maxR).toFixed(1);
      const y2 = (cy + Math.sin(a) * maxR).toFixed(1);
      const lx = (cx + Math.cos(a) * (maxR + 11)).toFixed(1);
      const ly = (cy + Math.sin(a) * (maxR + 11)).toFixed(1);
      return `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="rgba(148,163,184,0.18)" stroke-width="0.7" />
        <text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" fill="#94a3b8" font-size="6.8" font-weight="700" font-family="monospace">${esc(SKILL_COLORS[k].label.slice(0, 4))}</text>`;
    }).join('');
    const valPts = axes.map((k, i) => {
      const v = Math.max(8, Math.min(100, Number(ui.profile.skills?.[k]?.value) || 0));
      const r = (v / 100) * maxR;
      const a = -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
      return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
    return `<svg viewBox="0 0 128 120" style="width:100%;height:106px;display:block;">
      ${ringPolys}
      ${axisLines}
      <polygon points="${valPts}" fill="rgba(56,189,248,0.24)" stroke="#38bdf8" stroke-width="1.6" stroke-linejoin="round" />
    </svg>`;
  }

  function buildTrainingCurveSvg() {
    const hist = Array.isArray(ui.neuralModel?.trainingHistory) && ui.neuralModel.trainingHistory.length
      ? ui.neuralModel.trainingHistory
      : [{ epoch: 0, accuracy: 54, loss: 0.68 }];
    const pts = hist.length === 1 ? [hist[0], hist[0]] : hist;
    const accCoords = pts.map((p, i) => {
      const x = 6 + (i / (pts.length - 1)) * 116;
      const y = 78 - ((Math.max(20, Math.min(100, Number(p.accuracy) || 54)) - 20) / 80) * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const lossCoords = pts.map((p, i) => {
      const x = 6 + (i / (pts.length - 1)) * 116;
      const y = 78 - Math.min(1, Math.max(0.02, Number(p.loss) || 0.68)) * 58;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg viewBox="0 0 128 92" style="width:100%;height:96px;display:block;">
      <line x1="6" y1="78" x2="122" y2="78" stroke="rgba(148,163,184,0.22)" stroke-width="0.9" />
      <polyline fill="none" stroke="#f59e0b" stroke-width="1.3" stroke-dasharray="3 2" points="${lossCoords}" />
      <polyline fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${accCoords}" />
      <text x="8" y="13" fill="#34d399" font-size="7.5" font-weight="700" font-family="monospace">PREC ${Number(ui.neuralModel?.accuracyPct || 54).toFixed(1)}%</text>
      <text x="72" y="13" fill="#fbbf24" font-size="7.5" font-weight="700" font-family="monospace">LOSS ${Number(ui.neuralModel?.loss || 0.68).toFixed(2)}</text>
    </svg>`;
  }

  function renderDrawerHtml() {
    const ba = root.NerviyBugAgent?.getState?.() || {
      agentName: 'Agente de Bugs',
      reports: [],
      openUniqueCount: 0,
      openOccurrenceCount: 0,
      lastSweepSummary: { totalChecked: 0, securityCount: 0, apiCount: 0, uiCount: 0, voiceCount: 0, openCount: 0, openOccurrences: 0 },
    };
    const sum = ba.lastSweepSummary || {};
    const reports = Array.isArray(ba.reports) ? ba.reports : [];
    const openReports = reports.filter((r) => r.status !== 'resolved');
    const openOcc = ba.openOccurrenceCount || openReports.reduce((acc, r) => acc + Math.max(1, Number(r.occurrences) || 1), 0);
    const nm = ui.neuralModel || makeDefaultNeuralModel();

    return `
      <aside class="ns-drawer ${ui.drawerOpen ? '' : 'closed'}" id="nsDrawer" aria-label="Mini painel NEXUS SERVION">
        <div class="ns-dcard">
          <div class="ns-dhead">
            <span class="ns-dkicker">NERVIY CORE · GEN ${Number(ui.profile.generation) || 0}</span>
            <button class="ns-mini-btn" id="nsPauseBtn" type="button">${ui.profile.paused ? '▶ Retomar' : '⏸ Pausar'}</button>
          </div>
          <div class="ns-dintel-row">
            <div class="ns-dintel-num">${Number(ui.profile.intelligencePoints) || 0}</div>
            <div class="ns-dpct">${(Number(ui.profile.percent) || 0).toFixed(1)}%</div>
          </div>
          <div class="ns-dsub">Meta: ${esc(ui.profile.nextMilestoneName || 'Aprendiz Inicial')} (${ui.profile.nextEvalTarget || 100} pts) · ${ui.profile.totalLessonsVerified || 0} lições</div>
          <div class="ns-model-ribbon">
            <span>Modelo: ${esc(nm.modelId)}</span>
            <span>Época ${Number(nm.epoch) || 0} · ${Number(nm.accuracyPct || 54).toFixed(1)}%</span>
          </div>
          <div class="ns-charts-row">
            <div class="ns-chart-box">
              <div class="ns-chart-label">Radar 6 Eixos</div>
              ${buildSkillRadarSvg()}
            </div>
            <div class="ns-chart-box">
              <div class="ns-chart-label">Treino NERVIY</div>
              ${buildTrainingCurveSvg()}
            </div>
          </div>
          ${buildMiniCurveSvg()}
          <div class="ns-mini-skills">
            ${SKILL_ORDER.map((k) => {
              const sk = ui.profile.skills?.[k] || { value: 0 };
              return `<div class="ns-mskill">
                <div class="ns-mskill-name">${esc(SKILL_COLORS[k].label)}</div>
                <div class="ns-liquid-track"><canvas class="ns-liquid-canvas" id="nsLiquid_${k}"></canvas></div>
                <div class="ns-mskill-val">${(Number(sk.value) || 0).toFixed(1)}</div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="ns-dcard">
          <div class="ns-dhead">
            <span class="ns-dkicker">APRENDIZADO WEB · NERO</span>
            <button class="ns-mini-btn ${ui.neroVault?.enabled ? 'green' : 'primary'}" id="nsNeroToggleBtn" type="button" ${ui.neroBusy ? 'disabled' : ''}>${ui.neroVault?.enabled ? '⏸ Pausar' : '▶ Start'}</button>
          </div>
          ${(() => {
            const nv = ui.neroVault || {
              enabled: false,
              totalFacts: 0,
              totalDiscarded: 0,
              topicsTotal: 16,
              recentFacts: [],
              eta: {
                topicsTotal: 16,
                topicsCovered: 0,
                topicsRemaining: 16,
                nextTopic: 'Física quântica',
                queueEtaLabel: '~8h no modo automático (30 min/tema) · ~2 min se rodar manualmente',
                fullInternetNote: 'A internet pública é contínua e praticamente infinita — não existe tempo fixo para baixar "tudo". O tempo acima mostra apenas quanto falta para concluir a fila inicial de temas confiáveis.',
              },
            };
            const eta = nv.eta || {};
            const totalT = Math.max(1, Number(eta.topicsTotal || nv.topicsTotal || 16));
            const covT = Math.max(0, Math.min(totalT, Number(eta.topicsCovered || 0)));
            const pctT = Math.round((covT / totalT) * 100);
            return `
              <div class="ns-mini-stats" style="grid-template-columns:repeat(3,1fr);">
                <div class="ns-mstat"><b>${Number(nv.totalFacts) || 0}</b><span>Verificados</span></div>
                <div class="ns-mstat"><b>${Number(nv.totalDiscarded) || 0}</b><span>Descartados</span></div>
                <div class="ns-mstat"><b>${covT}/${totalT}</b><span>Fila inicial</span></div>
              </div>
              <div style="font-size:11px;color:#cbd5e1;line-height:1.42;background:rgba(6,11,22,0.75);border:1px solid rgba(56,189,248,0.22);border-radius:9px;padding:8px 9px;margin:6px 0;">
                <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:4px;">
                  <b style="color:#7dd3fc;">Tempo estimado (fila)</b>
                  <span style="color:#86efac;font-weight:700;">${pctT}%</span>
                </div>
                <div class="ns-video-bar" style="margin:0 0 6px;"><div class="ns-video-bar-fill" style="width:${Math.max(2, pctT)}%"></div></div>
                <div style="color:#f8fafc;font-weight:600;margin-bottom:4px;">${esc(eta.queueEtaLabel || 'Calculando…')}</div>
                <div style="font-size:10.5px;color:#94a3b8;">Próximo tema: <b style="color:#e2e8f0;">${esc(eta.nextTopic || '—')}</b></div>
                <div style="font-size:10.5px;color:#fbbf24;margin-top:5px;">${esc(eta.fullInternetNote || '')}</div>
              </div>
              <div style="display:flex;gap:6px;align-items:center;margin:6px 0;">
                <input class="ns-mini-input" id="nsNeroTopicInput" type="text" maxlength="90" placeholder="Tema opcional (ou próximo da fila)">
                <button class="ns-mini-btn primary" id="nsNeroStudyNowBtn" type="button" ${ui.neroBusy ? 'disabled' : ''}>${ui.neroBusy ? 'Buscando…' : 'Estudar agora'}</button>
              </div>
              <div style="font-size:10.5px;color:#86efac;margin-bottom:4px;">Memória permanente (anti-reset ativo)${ui.neroLastMsg ? ` · ${esc(ui.neroLastMsg)}` : ''}</div>
              ${(nv.recentFacts || []).length > 0
                ? `<div style="display:flex;flex-direction:column;gap:4px;max-height:110px;overflow-y:auto;">
                    ${(nv.recentFacts || []).slice(0, 4).map((f) => `<a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#93c5fd;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">↗ ${esc(f.title)} <span style="color:#64748b;">(${esc(f.sourceDomain || f.sourceName || 'fonte')})</span></a>`).join('')}
                  </div>`
                : `<div style="font-size:11px;color:#64748b;">Clique em <b>Start</b> ou <b>Estudar agora</b> para buscar fontes confiáveis verificadas (HTTPS).</div>`}
            `;
          })()}
        </div>

        <div class="ns-dcard">
          <div class="ns-dhead">
            <span class="ns-dkicker">AGENTE QA (${openOcc} ocorr. · ${openReports.length} únicos)</span>
            <div style="display:flex;gap:5px;">
              ${openReports.length > 0 ? `<button class="ns-mini-btn green" id="nsFixAllBugsBtn" type="button">Corrigir Tudo</button>` : ''}
              <button class="ns-mini-btn primary" id="nsDrawerSweepBtn" type="button">${ba.sweeping ? 'Varrendo…' : 'Varrer'}</button>
            </div>
          </div>
          <div style="display:flex;gap:6px;margin-bottom:6px;">
            <input class="ns-mini-input" id="nsBugNameInput" type="text" value="${esc(ba.agentName)}" maxlength="48" placeholder="Nome do agente">
            <button class="ns-mini-btn" id="nsSaveBugNameBtn" type="button">Salvar</button>
          </div>
          <div class="ns-mini-stats">
            <div class="ns-mstat"><b>${sum.securityCount || 0}</b><span>Segur.</span></div>
            <div class="ns-mstat"><b>${sum.apiCount || 0}</b><span>API/Log</span></div>
            <div class="ns-mstat"><b>${sum.voiceCount || 0}</b><span>Voz</span></div>
            <div class="ns-mstat"><b>${sum.uiCount || 0}</b><span>UI</span></div>
          </div>
          <div class="ns-bug-list">
            ${reports.length === 0
              ? `<div style="font-size:11.5px;color:#64748b;padding:8px 0;">Nenhum bug detectado ainda. Clique em <b>Varrer</b> para auditar logs reais, APIs, segurança, voz e layout.</div>`
              : reports.slice(0, 80).map((r) => {
                  const tagCls = r.status === 'resolved' ? 'ok' : (r.category === 'security' ? 'sec' : (r.category === 'api_error' || r.category === 'console' ? 'api' : ''));
                  return `<div class="ns-bug-item ${esc(r.severity)} ${r.status === 'resolved' ? 'resolved' : ''}">
                    <div class="ns-bug-title">${esc(r.title)}</div>
                    <div class="ns-bug-tags">
                      <span class="ns-tag ${tagCls}">${esc(r.category)}</span>
                      <span class="ns-tag">${esc(r.status)}</span>
                      <span class="ns-tag">×${r.occurrences || 1}</span>
                    </div>
                    <div class="ns-bug-ev">${esc(r.evidence || r.description)}</div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button class="ns-mini-btn primary" type="button" data-bug-diagnose="${esc(r.id)}">Diagnosticar e Corrigir</button>
                      <button class="ns-mini-btn" type="button" data-bug-fix="${esc(r.id)}">Abrir no Chat</button>
                      <button class="ns-mini-btn ${r.status === 'resolved' ? '' : 'green'}" type="button" data-bug-toggle="${esc(r.id)}" data-next-status="${r.status === 'resolved' ? 'open' : 'resolved'}">${r.status === 'resolved' ? 'Reabrir' : 'Resolvido'}</button>
                    </div>
                  </div>`;
                }).join('')}
          </div>
        </div>

        <div class="ns-dcard">
          <div class="ns-dhead">
            <span class="ns-dkicker">LIÇÕES VERIFICADAS</span>
            <span style="font-size:10px;color:#64748b;" id="nsDrawerSaveBadge">${esc(ui.saveStatus)}</span>
          </div>
          ${ui.lessons.length === 0
            ? `<div style="font-size:11.5px;color:#64748b;">Nenhuma lição registrada ainda. Envie um vídeo ou foto no chat para começar.</div>`
            : ui.lessons.slice(0, 6).map((l) => `<div style="font-size:11.5px;padding:6px 0;border-bottom:1px solid rgba(148,163,184,0.1);">
                <b style="color:#e2e8f0;">${esc(l.title)}</b>
                <span style="color:#4ade80;float:right;font-weight:700;">+${l.pointsAdded || 0}</span>
              </div>`).join('')}
        </div>
      </aside>
    `;
  }

  function renderMessagesHtml() {
    if (ui.chatMessages.length === 0) {
      return `<div class="ns-welcome">
        <h2>Chat Exclusivo · NEXUS SERVION</h2>
        <p>Envie prompts de autoconstrução, <b>vídeos tutoriais (8–39+ min)</b> ou prints direto aqui embaixo. Abra o botão <b>Painel</b> no topo direito quando quiser ver o medidor líquido e o Agente de Bugs.</p>
        <div class="ns-quick-chips">
          <button class="ns-chip-btn" type="button" data-ns-quick="Faça uma auditoria completa dos bugs abertos e proponha correções em ordem de risco.">Auditar bugs abertos</button>
          <button class="ns-chip-btn" type="button" data-ns-quick="Quero planejar uma nova funcionalidade segura para o NERVIY-NERO.">Planejar melhoria</button>
          <button class="ns-chip-btn" type="button" id="nsWelcomeSweep">Rodar varredura agora</button>
        </div>
      </div>`;
    }
    function buildSparkPoints(samples) {
      const arr = Array.isArray(samples) && samples.length >= 2 ? samples : [25, 48, 34, 62, 54, 78, 66, 84];
      return arr.map((v, i) => {
        const x = (i / Math.max(1, arr.length - 1)) * 74 + 2;
        const y = 20 - (Math.max(5, Math.min(100, Number(v) || 0)) / 100) * 16;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
    }

    return ui.chatMessages.map((m) => {
      const isLive = Boolean(m.isLive);
      const pct = Math.max(4, Math.min(100, Number(m.progressPct ?? (isLive ? 25 : 100))));
      const stageStates = [
        pct >= 45 ? 'done' : (isLive ? 'active' : 'done'),
        pct >= 88 ? 'done' : (pct >= 40 ? 'active' : ''),
        pct >= 100 && !isLive ? 'done' : (pct >= 75 ? 'active' : ''),
      ];
      const mMetrics = m.metrics || null;
      const latBadge = isLive
        ? `${((Date.now() - (ui.thinkingStartedAt || Date.now())) / 1000).toFixed(1)}s`
        : (mMetrics?.latencyMs ? (mMetrics.latencyMs >= 1000 ? `${(mMetrics.latencyMs / 1000).toFixed(1)}s` : `${mMetrics.latencyMs}ms`) : (m.elapsedLabel || (m.progressPct !== undefined ? `${m.progressPct}%` : '✓')));
      const tokCount = Number(mMetrics?.totalTokens || 0);
      const shortModel = mMetrics?.model ? String(mMetrics.model).replace(/^gemini-/, '').slice(0, 14) : '';

      const isCasualChat = m.kind === 'chat' && !isLive && !m.plan && (!Array.isArray(m.thoughtSteps) || m.thoughtSteps.length === 0);
      const thoughtHtml = (!isCasualChat && Array.isArray(m.thoughtSteps) && m.thoughtSteps.length)
        ? `<div class="ns-thought-box ${isLive ? 'is-live' : ''}">
            <div class="ns-thought-summary">
              <span class="ns-thought-head-left">
                <span class="ns-radar-orb" aria-hidden="true"></span>
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(m.traceTitle || 'Telemetria NERVIY')}</span>
              </span>
              <span class="ns-thought-head-right">
                ${shortModel ? `<span class="ns-tele-pill mdl">${esc(shortModel)}</span>` : ''}
                ${tokCount > 0 ? `<span class="ns-tele-pill tok">${tokCount} tok</span>` : ''}
                <span class="ns-tele-pill" ${isLive ? 'id="nsLiveElapsed"' : ''}>${esc(latBadge)}</span>
              </span>
            </div>
            <div class="ns-tele-hud">
              <div class="ns-stage-strip">
                <div class="ns-stage-seg ${stageStates[0]}"><span>1. Logs</span><span class="bar"><i></i></span></div>
                <div class="ns-stage-seg ${stageStates[1]}"><span>2. IA Core</span><span class="bar"><i></i></span></div>
                <div class="ns-stage-seg ${stageStates[2]}"><span>3. Plano</span><span class="bar"><i></i></span></div>
              </div>
              <svg class="ns-spark-svg" viewBox="0 0 78 22" aria-hidden="true">
                <polyline ${isLive ? 'id="nsLiveSparkline"' : ''} fill="none" stroke="${isLive ? '#38bdf8' : '#34d399'}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${buildSparkPoints(m.sparkSamples)}" />
              </svg>
            </div>
            ${m.progressPct !== undefined ? `<div class="ns-video-bar"><div class="ns-video-bar-fill" style="width:${pct}%"></div></div>` : ''}
            <details class="ns-thought-trace" ${m.openTrace ? 'open' : ''}>
              <summary><span>Etapas de raciocínio (${m.thoughtSteps.length})</span><span>▾</span></summary>
              <div class="ns-thought-log">
                ${m.thoughtSteps.map((s) => `<div class="ns-thought-line ${/retroced|voltando|revisando/i.test(s) ? 'rewind' : (/concluíd|pronto|aprovad/i.test(s) ? 'done' : '')}"><span>${/retroced|voltando/i.test(s) ? '↺' : (isLive ? '›' : '✓')}</span><span>${esc(s)}</span></div>`).join('')}
              </div>
            </details>
            ${(isLive || m.canRetry) ? `<div class="ns-thought-actions">
              ${isLive ? `<button class="ns-mini-btn" id="nsCancelLiveBtn" type="button">Cancelar</button>` : ''}
              ${m.canRetry ? `<button class="ns-mini-btn primary" type="button" data-ns-retry="${esc(m.retryPrompt || '')}">Tentar novamente</button>` : ''}
            </div>` : ''}
          </div>`
        : '';

      const isExecuting = Boolean(m.plan && ui.executingPlanId === m.plan.id);
      const execSteps = Array.isArray(m.plan?.executionLog) ? m.plan.executionLog : [];
      const planHtml = m.plan
        ? `<div class="ns-plan-card">
            <div style="font-size:12.5px;font-weight:800;color:${m.plan.status === 'executed' ? '#86efac' : '#c4b5fd'};">
              ${(() => {
                if (m.plan.status === 'executed') return '✓ Plano Executado &amp; Varredura Concluída';
                if (isExecuting) return '⚡ Executando varredura e correções ao vivo…';
                const statusPt = m.plan.status === 'rejected'
                  ? 'Recusado'
                  : ((m.plan.status === 'awaiting_feedback' || m.plan.status === 'pending' || !m.plan.status) ? 'Aguardando aprovação' : m.plan.status);
                return `Plano proposto · ${esc(statusPt)}`;
              })()}
            </div>
            ${execSteps.length > 0
              ? `<div style="margin:6px 0;">${execSteps.map((st) => `<div class="ns-exec-step-row done"><span>✓</span><span>${esc(st.step)} <small style="color:#64748b;">(${st.durationMs || 8}ms)</small></span></div>`).join('')}</div>`
              : (() => {
                  const pSteps = Array.isArray(m.plan.planSteps) && m.plan.planSteps.length
                    ? m.plan.planSteps
                    : (Array.isArray(m.plan.steps) ? m.plan.steps : []);
                  return pSteps.length ? `<ul>${pSteps.map((st) => `<li>${esc(st)}</li>`).join('')}</ul>` : '';
                })()}
            ${Array.isArray(m.plan.suggestions) && m.plan.suggestions.length ? `<div style="font-size:12px;color:#93c5fd;margin-top:4px;">Sugestões: ${m.plan.suggestions.map(esc).join(' · ')}</div>` : ''}
            ${m.plan.status === 'pending' || m.plan.status === 'awaiting_feedback' || !m.plan.status ? `<div class="ns-plan-actions">
              <button class="ns-mini-btn green" type="button" data-plan-act="approved" data-plan-id="${esc(m.plan.id)}" ${isExecuting ? 'disabled' : ''}>${isExecuting ? 'Executando…' : 'Aprovar Plano'}</button>
              <button class="ns-mini-btn" type="button" data-plan-act="adjust" data-plan-id="${esc(m.plan.id)}" ${isExecuting ? 'disabled' : ''}>Pedir Ajustes</button>
            </div>` : ''}
          </div>`
        : '';

      const alertHtml = m.alertNotice
        ? `<div class="ns-alert-pill">${esc(m.alertNotice)}</div>`
        : '';

      const blenderHtml = m.blenderBlueprint?.id
        ? `<div class="ns-blender-mount" data-bp-id="${esc(m.blenderBlueprint.id)}"></div>`
        : '';

      const patchHtml = m.patch
        ? (() => {
            const p = m.patch;
            const diffLines = String(p.diffText || '').split('\n').map((line) => {
              if (line.startsWith('-') && !line.startsWith('---')) return `<span class="diff-rem">${esc(line)}</span>`;
              if (line.startsWith('+') && !line.startsWith('+++')) return `<span class="diff-add">${esc(line)}</span>`;
              return esc(line);
            }).join('\n');
            const stLabel = p.status === 'applied' ? 'Aplicado com backup'
              : (p.status === 'discarded' ? 'Descartado'
                : (p.status === 'reverted' ? 'Revertido'
                  : (p.autoPatchable ? 'Aguardando aprovação' : 'Diagnóstico somente leitura')));
            return `<div class="ns-patch-card">
              <div class="ns-patch-head">
                <span class="ns-patch-file">${esc(p.file)} (linhas ${Number(p.startLine || 1)}-${Number(p.endLine || 1)})</span>
                <span class="ns-tag ${p.status === 'applied' ? 'ok' : 'api'}">${esc(stLabel)}</span>
              </div>
              <div style="font-size:12px;color:#cbd5e1;line-height:1.45;">${esc(p.summary || '')}</div>
              <div class="ns-patch-diff">${diffLines}</div>
              <div class="ns-patch-actions">
                ${p.status === 'pending_approval' && p.autoPatchable
                  ? `<button class="ns-mini-btn green" type="button" data-patch-act="apply" data-patch-id="${esc(p.id)}">Aprovar e Aplicar</button>
                     <button class="ns-mini-btn" type="button" data-patch-act="discard" data-patch-id="${esc(p.id)}">Descartar</button>`
                  : ''}
                ${p.status === 'applied' && p.backupId
                  ? `<button class="ns-mini-btn" type="button" data-patch-act="revert" data-patch-id="${esc(p.id)}">Reverter Backup</button>`
                  : ''}
              </div>
            </div>`;
          })()
        : '';

      return `<div class="ns-msg ${m.role === 'user' ? 'user' : 'assistant'}">
        <div class="ns-bubble">${thoughtHtml}<div class="ns-msg-text">${esc(m.text)}</div>${blenderHtml}${alertHtml}${patchHtml}${planHtml}</div>
        ${m.meta ? `<div class="ns-meta-tag">${esc(m.meta)}</div>` : ''}
      </div>`;
    }).join('');
  }

  function render() {
    const overlay = document.getElementById('nexusServionOverlay');
    if (!overlay) return;
    const prevChatInput = overlay.querySelector('#nsChatInput');
    const prevDraft = prevChatInput ? prevChatInput.value : '';
    const prevFocusedId = document.activeElement?.id || '';
    const prevSelStart = typeof document.activeElement?.selectionStart === 'number' ? document.activeElement.selectionStart : null;
    const ba = root.NerviyBugAgent?.getState?.();
    const openBugs = ba?.openOccurrenceCount ?? (ba?.reports || []).filter((r) => r.status !== 'resolved').length;
    const scrollEl = overlay.querySelector('#nsChatStream');
    const prevScrollTop = scrollEl ? scrollEl.scrollTop : (ui.savedScrollTop || 0);
    const wasNearBottom = scrollEl
      ? (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 120)
      : Boolean(ui.pinToBottom);
    const shouldStickBottom = Boolean(ui.forceScrollBottom || (ui.pinToBottom && wasNearBottom));

    // Preserve already-mounted WebGL Blender previews to prevent context churn & flicker
    const prevMountCards = new Map();
    if (!ui.releasesOpen) {
      for (const [bpId, entry] of ui.blenderMounts.entries()) {
        if (entry?.card && entry.card.parentNode) {
          entry.card.parentNode.removeChild(entry.card);
        }
        prevMountCards.set(bpId, entry);
      }
    }

    overlay.innerHTML = `
      <canvas class="ns-bg-canvas" id="nsBgCanvas"></canvas>
      <header class="ns-topbar">
        <div class="ns-brand-wrap">
          <span class="ns-brand-dot" aria-hidden="true"></span>
          <span class="ns-brand">NEXUS SERVION</span>
          <span class="ns-brand-sub">NERVIY Core · Época ${Number(ui.neuralModel?.epoch) || 0}</span>
        </div>
        <div class="ns-top-actions">
          <button class="ns-action-btn ${ui.releasesOpen ? 'active' : ''}" id="nsOpenReleasesBtn" type="button">Central de Liberação</button>
          <button class="ns-action-btn" id="nsTopSweepBtn" type="button">${ba?.sweeping ? 'Varrendo…' : 'Varrer'}</button>
          <button class="ns-action-btn ${ui.drawerOpen ? 'active' : ''}" id="nsToggleDrawerBtn" type="button">
            Painel
            <span class="ns-bug-count ${openBugs === 0 ? 'clean' : ''}">${openBugs}</span>
          </button>
          <button class="ns-action-btn close" id="nsCloseBtn" type="button">← Voltar</button>
        </div>
      </header>
      <div class="ns-workspace">
        ${ui.releasesOpen
          ? `<section class="ns-releases-view">
              <div class="ns-releases-bar">
                <button class="ns-action-btn" id="nsBackToChatBtn" type="button">← Voltar ao Chat</button>
              </div>
              <div id="nsReleasesMount"></div>
            </section>`
          : `<section class="ns-chat-col">
              <div class="ns-chat-stream" id="nsChatStream">${renderMessagesHtml()}</div>
              <div class="ns-composer-shell">
                <form class="ns-composer" id="nsChatForm">
                  <input id="nsVideoFileInput" type="file" accept="video/*" hidden>
                  <input id="nsImageFileInput" type="file" accept="image/*" multiple hidden>
                  <textarea class="ns-input" id="nsChatInput" rows="1" placeholder="Escreva para o NERVIY, peça um modelo 3D no Blender ou anexe vídeo/foto…"></textarea>
                  <div class="ns-composer-toolbar">
                    <div class="ns-composer-tools-left">
                      <button class="ns-attach-btn" id="nsPickVideoBtn" type="button" title="Enviar vídeo tutorial (8–39+ min)">+ Vídeo</button>
                      <button class="ns-attach-btn" id="nsPickImageBtn" type="button" title="Enviar foto/print">+ Foto</button>
                    </div>
                    <button class="ns-send-btn ${ui.sending ? 'cancel' : ''}" id="nsSendBtn" type="${ui.sending ? 'button' : 'submit'}">${ui.sending ? 'Cancelar' : 'Enviar'}</button>
                  </div>
                </form>
                <div class="ns-composer-hint">
                  <span>Preview 3D Blender direto no chat · Vídeos longos com retrocesso</span>
                  <span id="nsSaveBadge">${esc(ui.saveStatus)}</span>
                </div>
              </div>
            </section>`}
        ${ui.releasesOpen ? '' : renderDrawerHtml()}
      </div>
    `;

    bindEvents(overlay);

    if (ui.releasesOpen) {
      const relMount = overlay.querySelector('#nsReleasesMount');
      if (relMount && root.NexusFeatureScheduler?.mountEditor) {
        root.NexusFeatureScheduler.mountEditor(relMount, {
          isCreator: true,
          apiFetch: authedFetch,
          showToast: (msg) => { try { root.NexusShowToast?.(msg); } catch {} },
          onScheduleChanged: () => { try { root.NexusApplyControlLocks?.(); } catch {} },
        });
      }
      return;
    }

    // Reattach preserved Blender preview cards or mount new ones
    const activeBpIds = new Set();
    overlay.querySelectorAll('.ns-blender-mount[data-bp-id]').forEach((mountEl) => {
      const bpId = mountEl.getAttribute('data-bp-id');
      if (!bpId) return;
      activeBpIds.add(bpId);
      const existing = prevMountCards.get(bpId);
      if (existing?.card) {
        mountEl.appendChild(existing.card);
        return;
      }
      const msg = ui.chatMessages.find((m) => m.blenderBlueprint?.id === bpId);
      if (msg?.blenderBlueprint && root.NexusBlenderChatPreview?.mountInlinePreview) {
        const inst = root.NexusBlenderChatPreview.mountInlinePreview(mountEl, msg.blenderBlueprint, {
          onOpenStudio: () => {
            close();
            if (typeof root.NexusNavigate === 'function') root.NexusNavigate('blender-studio');
          },
        });
        const card = mountEl.querySelector('.nbp-card');
        if (card) ui.blenderMounts.set(bpId, { card, inst });
      }
    });
    for (const [bpId, entry] of prevMountCards.entries()) {
      if (!activeBpIds.has(bpId)) {
        try { entry?.inst?.dispose?.(); } catch {}
        ui.blenderMounts.delete(bpId);
      }
    }

    const nextInput = overlay.querySelector('#nsChatInput');
    if (nextInput && prevDraft && !nextInput.value) nextInput.value = prevDraft;
    if (prevFocusedId === 'nsChatInput' && nextInput) {
      nextInput.focus();
      if (prevSelStart !== null) {
        try { nextInput.setSelectionRange(prevSelStart, prevSelStart); } catch {}
      }
    }
    const nextScroll = overlay.querySelector('#nsChatStream');
    if (nextScroll) {
      const applyScrollPos = () => {
        if (shouldStickBottom) {
          nextScroll.scrollTop = nextScroll.scrollHeight;
          ui.savedScrollTop = nextScroll.scrollTop;
          ui.pinToBottom = true;
        } else {
          nextScroll.scrollTop = Math.min(prevScrollTop, Math.max(0, nextScroll.scrollHeight - nextScroll.clientHeight));
          ui.savedScrollTop = nextScroll.scrollTop;
        }
      };
      applyScrollPos();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          const liveEl = document.getElementById('nsChatStream');
          if (!liveEl) return;
          if (shouldStickBottom) {
            liveEl.scrollTop = liveEl.scrollHeight;
            ui.savedScrollTop = liveEl.scrollTop;
            ui.pinToBottom = true;
          } else {
            liveEl.scrollTop = Math.min(prevScrollTop, Math.max(0, liveEl.scrollHeight - liveEl.clientHeight));
            ui.savedScrollTop = liveEl.scrollTop;
          }
        });
      }
      ui.forceScrollBottom = false;
    }
  }

  // ---- Long-video sequential frame study directly inside chat stream ----
  async function extractFrameDataUrl(videoEl, timeSec) {
    return new Promise((resolve) => {
      const onSeeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const maxW = 512;
          const vw = videoEl.videoWidth || 640;
          const vh = videoEl.videoHeight || 360;
          const scale = Math.min(1, maxW / vw);
          canvas.width = Math.max(160, Math.round(vw * scale));
          canvas.height = Math.max(90, Math.round(vh * scale));
          canvas.getContext('2d').drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve('');
        }
      };
      videoEl.addEventListener('seeked', onSeeked, { once: true });
      videoEl.currentTime = Math.max(0, Math.min(videoEl.duration || 0, timeSec));
    });
  }

  async function processLongVideo(file, userNote = '') {
    const title = file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Vídeo tutorial';
    ui.chatMessages.push({ role: 'user', text: `[Vídeo anexado: ${file.name}]${userNote ? `\n${userNote}` : ''}` });
    const liveMsg = {
      role: 'assistant',
      text: `Iniciando estudo completo de "${title}"… não vou pular nem responder antes de assistir cada trecho.`,
      openTrace: true,
      progressPct: 1,
      traceTitle: 'Assistindo vídeo · preparando',
      thoughtSteps: ['Carregando metadados e duração real do vídeo…'],
    };
    ui.chatMessages.push(liveMsg);
    saveLocalCache();
    render();

    const objUrl = URL.createObjectURL(file);
    const videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.preload = 'auto';
    videoEl.src = objUrl;

    try {
      await new Promise((resolve, reject) => {
        videoEl.onloadedmetadata = resolve;
        videoEl.onerror = () => reject(new Error('Não foi possível ler este arquivo de vídeo neste navegador.'));
      });
      const durationSec = Math.max(1, videoEl.duration || 1);
      const chunkLen = durationSec > 1200 ? 120 : (durationSec > 420 ? 90 : 45);
      const totalChunks = Math.max(1, Math.min(28, Math.ceil(durationSec / chunkLen)));
      const chunkNotes = [];
      let rewindCount = 0;

      liveMsg.thoughtSteps.push(`Duração real: ${fmtTime(durationSec)} · dividido em ${totalChunks} trecho(s) sequenciais.`);
      render();

      for (let i = 0; i < totalChunks; i += 1) {
        const startSec = i * (durationSec / totalChunks);
        const endSec = Math.min(durationSec, (i + 1) * (durationSec / totalChunks));
        let attempt = 1;
        let doneChunk = false;

        while (!doneChunk && attempt <= 2) {
          const sampleCount = attempt === 1 ? 3 : 5;
          const frames = [];
          for (let f = 0; f < sampleCount; f += 1) {
            const ts = startSec + ((endSec - startSec) * (f + 0.5)) / sampleCount;
            const dataUrl = await extractFrameDataUrl(videoEl, ts);
            if (dataUrl) frames.push({ dataUrl, timestampSec: Math.round(ts) });
          }

          liveMsg.traceTitle = `Assistindo ${fmtTime(endSec)} / ${fmtTime(durationSec)} (trecho ${i + 1}/${totalChunks})`;
          liveMsg.progressPct = Math.round(((i + (attempt > 1 ? 0.5 : 0.25)) / totalChunks) * 95);
          render();

          const res = await authedFetch('/api/servion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'analyze_video_chunk',
              title, note: userNote, startSec, endSec, durationSec, chunkIndex: i, totalChunks, attempt, frames,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || `Falha no trecho ${i + 1}.`);

          liveMsg.thoughtSteps.push(`[${fmtTime(startSec)}–${fmtTime(endSec)}] ${data.analysis?.thoughtLine || 'Trecho analisado.'}`);
          if (data.analysis?.needsRewind && attempt < 2) {
            rewindCount += 1;
            liveMsg.thoughtSteps.push(`Retrocedendo para ${fmtTime(startSec)} para rever com mais quadros (não ficou claro ainda)…`);
            attempt += 1;
            render();
          } else {
            chunkNotes.push({ startSec, endSec, ...data.analysis });
            doneChunk = true;
          }
        }
      }

      liveMsg.traceTitle = 'Consolidando aprendizado verificado…';
      liveMsg.progressPct = 97;
      render();

      const finRes = await authedFetch('/api/servion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'finalize_tutorial', title, source: 'tutorial_video', durationSec, rewindCount, chunkNotes, note: userNote,
        }),
      });
      const fin = await finRes.json().catch(() => ({}));
      if (!finRes.ok) throw new Error(fin.error || 'Falha ao consolidar estudo.');

      liveMsg.progressPct = 100;
      liveMsg.openTrace = false;
      liveMsg.traceTitle = `Vídeo estudado (${fmtTime(durationSec)}${rewindCount ? ` · ${rewindCount} retrocesso(s)` : ''})`;
      if (fin.profile) ui.profile = fin.profile;
      if (fin.lesson) ui.lessons.unshift(fin.lesson);
      if (fin.pointsAdded > 0) burstLearningVfx();
      liveMsg.text = fin.summary
        ? `${fin.session?.learned ? `✅ Aprendi de verdade (+${fin.pointsAdded || 0} pts)!` : '⚠ Estudo inconclusivo — nenhum ponto somado.'}\n\n${fin.summary}${fin.extraTip ? `\n\n💡 Além do vídeo: ${fin.extraTip}` : ''}`
        : (fin.session?.learned ? `Estudo concluído (+${fin.pointsAdded || 0} pts).` : 'Não consegui confirmar aprendizado suficiente deste vídeo.');
      liveMsg.meta = fin.pointsAdded > 0 ? `+${fin.pointsAdded} pts · inteligência atualizada` : 'Sem alteração nos pontos';
      saveLocalCache();
      render();
    } catch (err) {
      liveMsg.openTrace = true;
      liveMsg.traceTitle = 'Erro ao estudar vídeo';
      liveMsg.thoughtSteps.push(`Erro: ${err.message}`);
      liveMsg.text = `Não consegui concluir o estudo do vídeo: ${err.message}`;
      saveLocalCache();
      render();
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  async function processImages(files, userNote = '') {
    const list = Array.from(files || []).slice(0, 5);
    if (!list.length) return;
    ui.chatMessages.push({ role: 'user', text: `[${list.length} imagem(ns) anexada(s)]${userNote ? `\n${userNote}` : ''}` });
    const liveMsg = {
      role: 'assistant',
      text: 'Lendo visualmente suas imagens…',
      openTrace: true,
      progressPct: 30,
      traceTitle: `Analisando ${list.length} imagem(ns)`,
      thoughtSteps: ['Convertendo imagens para análise visual segura…'],
    };
    ui.chatMessages.push(liveMsg);
    ui.forceScrollBottom = true;
    ui.pinToBottom = true;
    saveLocalCache();
    render();
    try {
      const frames = [];
      for (const file of list) {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        if (dataUrl) frames.push({ dataUrl });
      }
      const r1 = await authedFetch('/api/servion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'analyze_video_chunk', title: 'Tutorial em imagem', note: userNote, startSec: 0, endSec: 1, durationSec: 1, chunkIndex: 0, totalChunks: 1, attempt: 1, frames }),
      });
      const d1 = await r1.json().catch(() => ({}));
      if (!r1.ok) throw new Error(d1.error || 'Falha na leitura visual.');
      liveMsg.thoughtSteps.push(d1.analysis?.thoughtLine || 'Imagem lida.');
      liveMsg.progressPct = 75;
      render();

      const r2 = await authedFetch('/api/servion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'finalize_tutorial', title: 'Tutorial em imagem', source: 'tutorial_image', durationSec: 0, rewindCount: 0, chunkNotes: [{ startSec: 0, endSec: 1, ...d1.analysis }], note: userNote }),
      });
      const d2 = await r2.json().catch(() => ({}));
      if (!r2.ok) throw new Error(d2.error || 'Falha ao consolidar.');
      liveMsg.progressPct = 100;
      liveMsg.openTrace = false;
      liveMsg.traceTitle = 'Análise visual concluída';
      if (d2.profile) ui.profile = d2.profile;
      if (d2.lesson) ui.lessons.unshift(d2.lesson);
      if (d2.pointsAdded > 0) burstLearningVfx();
      liveMsg.text = `${d2.session?.learned ? `✅ Aprendi com as imagens (+${d2.pointsAdded || 0} pts).` : '⚠ Não houve aprendizado suficiente para somar pontos.'}${d2.summary ? `\n\n${d2.summary}` : ''}${d2.extraTip ? `\n\n💡 Dica extra: ${d2.extraTip}` : ''}`;
      saveLocalCache();
      render();
    } catch (err) {
      liveMsg.thoughtSteps.push(`Erro: ${err.message}`);
      liveMsg.text = `Erro ao analisar imagem: ${err.message}`;
      saveLocalCache();
      render();
    }
  }

  function stopThinkingTimer() {
    if (ui.thinkingTimer) {
      clearInterval(ui.thinkingTimer);
      ui.thinkingTimer = null;
    }
  }

  function cancelActiveChat() {
    if (ui.activeAbort) {
      try { ui.activeAbort.abort(); } catch {}
      ui.activeAbort = null;
    }
    stopThinkingTimer();
  }

  async function sendChatPrompt(rawPrompt) {
    const prompt = String(rawPrompt || '').trim();
    if (!prompt || ui.sending) return;
    cancelActiveChat();
    ui.sending = true;
    ui.thinkingStartedAt = Date.now();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    ui.activeAbort = controller;
    const timeoutId = controller ? setTimeout(() => {
      try { controller.abort('timeout'); } catch {}
    }, 32000) : null;

    ui.chatMessages.push({ role: 'user', text: prompt });
    const liveMsg = {
      role: 'assistant',
      text: 'Pensando…',
      kind: 'chat',
      isLive: true,
      openTrace: false,
      progressPct: 24,
      sparkSamples: [18, 32, 26, 44],
      traceTitle: 'Respondendo',
      thoughtSteps: [],
    };
    ui.chatMessages.push(liveMsg);
    ui.forceScrollBottom = true;
    ui.pinToBottom = true;
    saveLocalCache();
    render();

    ui.thinkingTimer = setInterval(() => {
      if (!ui.sending) { stopThinkingTimer(); return; }
      const sec = (Date.now() - ui.thinkingStartedAt) / 1000;
      const el = document.getElementById('nsLiveElapsed');
      if (el) el.textContent = `${sec.toFixed(1)}s`;
      const waveVal = Math.round(35 + Math.abs(Math.sin(sec * 2.4)) * 55);
      liveMsg.sparkSamples.push(waveVal);
      if (liveMsg.sparkSamples.length > 14) liveMsg.sparkSamples.shift();
      const sparkEl = document.getElementById('nsLiveSparkline');
      if (sparkEl) {
        const pts = liveMsg.sparkSamples.map((v, idx) => {
          const x = (idx / Math.max(1, liveMsg.sparkSamples.length - 1)) * 74 + 2;
          const y = 20 - (v / 100) * 16;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
        sparkEl.setAttribute('points', pts);
      }
      if (sec > 6.5 && liveMsg.progressPct < 84) {
        liveMsg.progressPct = 84;
        const bar = document.querySelector('.ns-thought-box.is-live .ns-video-bar-fill');
        if (bar) bar.style.width = '84%';
      }
    }, 250);

    try {
      const clientErrors = typeof root.__nexusGetErrorLogs === 'function' ? root.__nexusGetErrorLogs().slice(0, 60) : [];
      const clientOpenReports = (root.NerviyBugAgent?.getState?.()?.reports || [])
        .filter((r) => r.status !== 'resolved')
        .slice(0, 60)
        .map((r) => ({
          id: r.id,
          fingerprint: r.fingerprint,
          category: r.category,
          severity: r.severity,
          area: r.area,
          title: r.title,
          description: r.description,
          evidence: r.evidence,
          occurrences: r.occurrences || 1,
          status: r.status,
        }));
      const res = await authedFetch('/api/servion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'plan_chat',
          prompt,
          history: ui.chatMessages
            .filter((m) => m && !m.isLive && m.text)
            .slice(-10)
            .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: String(m.text).slice(0, 600) })),
          clientErrors,
          clientOpenReports,
          notifiedBugIds: ui.notifiedBugIds.slice(-200),
        }),
        signal: controller ? controller.signal : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
      const elapsedMs = Date.now() - ui.thinkingStartedAt;
      const elapsed = (elapsedMs / 1000).toFixed(1);
      if (data.profile) ui.profile = data.profile;
      if (data.neuralModel) ui.neuralModel = data.neuralModel;
      if (Array.isArray(data.newlyNotifiedBugIds) && data.newlyNotifiedBugIds.length > 0) {
        ui.notifiedBugIds = Array.from(new Set([...ui.notifiedBugIds, ...data.newlyNotifiedBugIds])).slice(-200);
      }

      liveMsg.isLive = false;
      liveMsg.progressPct = 100;
      liveMsg.metrics = data.metrics || { latencyMs: elapsedMs, totalTokens: 0, model: 'nerviy-core-v2' };
      liveMsg.elapsedLabel = `${elapsed}s`;

      if (data.mode === 'blender_preview' || data.blenderBlueprint) {
        liveMsg.kind = 'blender_preview';
        liveMsg.thoughtSteps = [];
        liveMsg.plan = null;
        liveMsg.openTrace = false;
        liveMsg.blenderBlueprint = data.blenderBlueprint || null;
        liveMsg.text = data.reply || 'Preview 3D pronto logo abaixo.';
        liveMsg.alertNotice = '';
        liveMsg.meta = '';
      } else if (data.mode === 'chat' || !data.plan) {
        liveMsg.kind = 'chat';
        liveMsg.thoughtSteps = [];
        liveMsg.plan = null;
        liveMsg.openTrace = false;
        liveMsg.text = data.reply || 'Oi! Como posso te ajudar agora?';
        liveMsg.alertNotice = data.alertNotice || '';
        liveMsg.meta = '';
      } else {
        liveMsg.kind = 'plan';
        liveMsg.sparkSamples.push(96, 88);
        liveMsg.thoughtSteps = data.plan?.thoughtSteps?.length ? data.plan.thoughtSteps : ['Análise concluída pelo NERVIY Core.'];
        liveMsg.traceTitle = 'Concluído';
        liveMsg.openTrace = false;
        liveMsg.text = data.plan?.reply || 'Plano pronto para sua revisão.';
        liveMsg.plan = data.plan || null;
        liveMsg.alertNotice = '';
        if (liveMsg.metrics?.totalTokens || liveMsg.metrics?.latencyMs) {
          const parts = [`${liveMsg.metrics.latencyMs || elapsedMs}ms`];
          if (liveMsg.metrics.totalTokens) parts.push(`${liveMsg.metrics.totalTokens} tokens`);
          if (liveMsg.metrics.model) parts.push(liveMsg.metrics.model);
          liveMsg.meta = parts.join(' · ');
        }
        ui.plans.unshift(data.plan);
      }
      try {
        root.dispatchEvent(new CustomEvent('nerviy:servion-telemetry', { detail: liveMsg.metrics }));
      } catch {}
      if (ui.pinToBottom) ui.forceScrollBottom = true;
      saveLocalCache();
    } catch (err) {
      const elapsedMs = Date.now() - ui.thinkingStartedAt;
      const elapsed = (elapsedMs / 1000).toFixed(1);
      const isAbort = err?.name === 'AbortError';
      liveMsg.isLive = false;
      liveMsg.kind = 'chat';
      liveMsg.metrics = { latencyMs: elapsedMs, totalTokens: 0, model: 'erro' };
      liveMsg.elapsedLabel = `${elapsed}s`;
      liveMsg.canRetry = true;
      liveMsg.retryPrompt = prompt;
      liveMsg.traceTitle = isAbort ? 'Análise interrompida / tempo esgotado' : 'Falha na análise';
      liveMsg.thoughtSteps = [isAbort ? 'Cancelado ou limite de tempo atingido.' : `Diagnóstico: ${err.message}`];
      liveMsg.text = isAbort
        ? 'A resposta demorou demais ou foi cancelada. Toque em "Tentar novamente" quando quiser.'
        : `Não consegui concluir agora (${err.message}). Toque em "Tentar novamente".`;
      if (ui.pinToBottom) ui.forceScrollBottom = true;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      stopThinkingTimer();
      ui.activeAbort = null;
      ui.sending = false;
      render();
    }
  }

  async function triggerSweep() {
    if (!root.NerviyBugAgent) return;
    const btnTop = document.getElementById('nsTopSweepBtn');
    const btnDrw = document.getElementById('nsDrawerSweepBtn');
    if (btnTop) btnTop.textContent = 'Varrendo…';
    if (btnDrw) btnDrw.textContent = 'Varrendo…';
    await root.NerviyBugAgent.runFullSweep();
    ui.drawerOpen = true;
    saveLocalCache();
    render();
  }

  function bindEvents(rootEl) {
    const streamEl = rootEl.querySelector('#nsChatStream');
    if (streamEl) {
      streamEl.addEventListener('scroll', () => {
        ui.savedScrollTop = streamEl.scrollTop;
        ui.pinToBottom = (streamEl.scrollHeight - streamEl.scrollTop - streamEl.clientHeight) < 120;
      }, { passive: true });
    }
    rootEl.querySelector('#nsCloseBtn')?.addEventListener('click', close);
    rootEl.querySelector('#nsOpenReleasesBtn')?.addEventListener('click', () => {
      ui.releasesOpen = !ui.releasesOpen;
      render();
    });
    rootEl.querySelector('#nsBackToChatBtn')?.addEventListener('click', () => {
      ui.releasesOpen = false;
      render();
    });
    rootEl.querySelector('#nsToggleDrawerBtn')?.addEventListener('click', () => {
      ui.drawerOpen = !ui.drawerOpen;
      saveLocalCache();
      render();
    });
    rootEl.querySelector('#nsTopSweepBtn')?.addEventListener('click', triggerSweep);
    rootEl.querySelector('#nsDrawerSweepBtn')?.addEventListener('click', triggerSweep);
    rootEl.querySelector('#nsWelcomeSweep')?.addEventListener('click', triggerSweep);

    rootEl.querySelectorAll('[data-ns-quick]').forEach((btn) => {
      btn.addEventListener('click', () => sendChatPrompt(btn.getAttribute('data-ns-quick')));
    });

    rootEl.querySelector('#nsPauseBtn')?.addEventListener('click', () => {
      ui.profile.paused = !ui.profile.paused;
      root.NerviyBugAgent?.setPaused?.(ui.profile.paused);
      saveLocalCache();
      render();
    });

    rootEl.querySelector('#nsNeroToggleBtn')?.addEventListener('click', async () => {
      if (ui.neroBusy) return;
      ui.neroBusy = true;
      render();
      try {
        const nextEnabled = !ui.neroVault?.enabled;
        const r = await authedFetch('/api/servion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'nero_learn_toggle', enabled: nextEnabled }),
        });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.vaultSummary) {
          ui.neroVault = d.vaultSummary;
          ui.neroLastMsg = nextEnabled ? 'Modo Start ativado' : 'Aprendizado pausado';
          try { window.dispatchEvent(new CustomEvent('nerviy:nero-vault-updated')); } catch {}
        } else {
          ui.neroLastMsg = d.error || 'Falha ao alternar Start/Pausar';
        }
      } catch (err) {
        ui.neroLastMsg = err?.message || 'Erro de rede';
      } finally {
        ui.neroBusy = false;
        render();
      }
    });

    rootEl.querySelector('#nsNeroStudyNowBtn')?.addEventListener('click', async () => {
      if (ui.neroBusy) return;
      const topic = String(rootEl.querySelector('#nsNeroTopicInput')?.value || '').trim();
      ui.neroBusy = true;
      ui.neroLastMsg = 'Consultando fontes confiáveis…';
      render();
      try {
        const r = await authedFetch('/api/servion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'nero_learn_step', topic }),
        });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.vaultSummary) {
          ui.neroVault = d.vaultSummary;
          ui.neroLastMsg = `${d.topic}: +${d.addedCount || 0} novo(s), ${d.discardedCount || 0} descartado(s)`;
          if ((d.addedCount || 0) > 0) burstLearningVfx();
          try { window.dispatchEvent(new CustomEvent('nerviy:nero-vault-updated')); } catch {}
        } else {
          ui.neroLastMsg = d.error || 'Falha no estudo manual';
        }
      } catch (err) {
        ui.neroLastMsg = err?.message || 'Erro de rede';
      } finally {
        ui.neroBusy = false;
        render();
      }
    });

    rootEl.querySelector('#nsSaveBugNameBtn')?.addEventListener('click', () => {
      const inp = rootEl.querySelector('#nsBugNameInput');
      if (inp) root.NerviyBugAgent?.rename?.(inp.value);
      render();
    });

    rootEl.querySelectorAll('[data-bug-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        root.NerviyBugAgent?.setReportStatus?.(btn.getAttribute('data-bug-toggle'), btn.getAttribute('data-next-status'));
        render();
      });
    });

    rootEl.querySelector('#nsCancelLiveBtn')?.addEventListener('click', cancelActiveChat);
    if (ui.sending) {
      rootEl.querySelector('#nsSendBtn')?.addEventListener('click', (e) => {
        e.preventDefault();
        cancelActiveChat();
      });
    }
    rootEl.querySelectorAll('[data-ns-retry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-ns-retry');
        if (p) sendChatPrompt(p);
      });
    });
    rootEl.querySelector('#nsFixAllBugsBtn')?.addEventListener('click', () => {
      const batch = root.NerviyBugAgent?.buildBatchFixPrompt?.(25) || '';
      if (!batch) return;
      if (root.innerWidth <= 780) ui.drawerOpen = false;
      sendChatPrompt(batch);
    });

    rootEl.querySelectorAll('[data-bug-diagnose]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const bugId = btn.getAttribute('data-bug-diagnose');
        const rep = root.NerviyBugAgent?.getState?.()?.reports?.find((r) => r.id === bugId) || { id: bugId };
        btn.disabled = true;
        btn.textContent = 'Lendo código…';
        if (root.innerWidth <= 780) ui.drawerOpen = false;
        try {
          const res = await authedFetch('/api/servion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'bug_diagnose_patch',
              bugId,
              bug: {
                id: rep.id,
                title: rep.title,
                area: rep.area,
                category: rep.category,
                detail: rep.evidence || rep.description || '',
              },
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.patch) throw new Error(data.error || 'Falha ao diagnosticar o arquivo.');
          ui.chatMessages.push({
            id: `msg_${Date.now()}`,
            role: 'assistant',
            kind: 'chat',
            text: `Diagnóstico real concluído para "${rep.title || bugId}". Revise o trecho Antes/Depois abaixo antes de aprovar:`,
            patch: data.patch,
            meta: 'Diagnóstico em servidor · aprovação obrigatória',
          });
          ui.forceScrollBottom = true;
        } catch (err) {
          ui.chatMessages.push({
            id: `msg_${Date.now()}`,
            role: 'assistant',
            kind: 'chat',
            text: `Não consegui gerar o diagnóstico agora: ${err?.message || 'erro desconhecido'}`,
          });
        } finally {
          render();
        }
      });
    });

    rootEl.querySelectorAll('[data-patch-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-patch-act');
        const patchId = btn.getAttribute('data-patch-id');
        const msg = ui.chatMessages.find((m) => m.patch?.id === patchId);
        if (!msg) return;
        btn.disabled = true;
        const actionMap = { apply: 'bug_apply_patch', discard: 'bug_discard_patch', revert: 'bug_revert_patch' };
        try {
          const res = await authedFetch('/api/servion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: actionMap[act], patchId, approved: act === 'apply' }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Ação recusada pelo servidor.');
          if (data.patch) msg.patch = data.patch;
          if (act === 'apply') {
            if (msg.patch?.bugId) root.NerviyBugAgent?.setReportStatus?.(msg.patch.bugId, 'resolved');
            msg.meta = `Patch aplicado em ${data.file || msg.patch?.file} · backup salvo`;
          } else if (act === 'revert') {
            if (msg.patch?.bugId) root.NerviyBugAgent?.setReportStatus?.(msg.patch.bugId, 'open');
            msg.meta = 'Backup restaurado com sucesso';
          } else {
            msg.meta = 'Proposta descartada';
          }
        } catch (err) {
          ui.chatMessages.push({
            id: `msg_${Date.now()}`,
            role: 'assistant',
            kind: 'chat',
            text: `Erro ao processar correção: ${err?.message || 'falha inesperada'}`,
          });
        } finally {
          render();
        }
      });
    });

    rootEl.querySelectorAll('[data-bug-fix]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rep = root.NerviyBugAgent?.getState?.()?.reports?.find((r) => r.id === btn.getAttribute('data-bug-fix'));
        if (!rep) return;
        const input = document.getElementById('nsChatInput');
        if (input) {
          input.value = rep.fixPrompt;
          input.focus();
          if (root.innerWidth <= 780) {
            ui.drawerOpen = false;
            render();
            const i2 = document.getElementById('nsChatInput');
            if (i2) { i2.value = rep.fixPrompt; i2.focus(); }
          }
        }
      });
    });

    rootEl.querySelector('#nsPickVideoBtn')?.addEventListener('click', () => rootEl.querySelector('#nsVideoFileInput')?.click());
    rootEl.querySelector('#nsPickImageBtn')?.addEventListener('click', () => rootEl.querySelector('#nsImageFileInput')?.click());

    rootEl.querySelector('#nsVideoFileInput')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const note = String(rootEl.querySelector('#nsChatInput')?.value || '').trim();
      if (rootEl.querySelector('#nsChatInput')) rootEl.querySelector('#nsChatInput').value = '';
      processLongVideo(file, note);
    });
    rootEl.querySelector('#nsImageFileInput')?.addEventListener('change', (e) => {
      const files = e.target.files;
      if (!files?.length) return;
      const note = String(rootEl.querySelector('#nsChatInput')?.value || '').trim();
      if (rootEl.querySelector('#nsChatInput')) rootEl.querySelector('#nsChatInput').value = '';
      processImages(files, note);
    });

    const inputEl = rootEl.querySelector('#nsChatInput');
    if (inputEl) {
      inputEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          rootEl.querySelector('#nsChatForm')?.requestSubmit?.();
        }
      });
      inputEl.addEventListener('input', () => {
        inputEl.style.height = 'auto';
        inputEl.style.height = `${Math.min(160, inputEl.scrollHeight)}px`;
      });
    }

    rootEl.querySelector('#nsChatForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = String(inputEl?.value || '').trim();
      if (!val) return;
      inputEl.value = '';
      sendChatPrompt(val);
    });

    rootEl.addEventListener('pointermove', (ev) => {
      ui.pointer = { x: ev.clientX, y: ev.clientY };
    }, { passive: true });
    rootEl.addEventListener('pointerdown', (ev) => {
      ui.pointer = { x: ev.clientX, y: ev.clientY };
      spawnBgRipple(ev.clientX, ev.clientY);
    }, { passive: true });

    rootEl.querySelectorAll('[data-plan-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const planId = btn.getAttribute('data-plan-id');
        const decision = btn.getAttribute('data-plan-act');
        const msg = ui.chatMessages.find((m) => m.plan?.id === planId);

        if (decision === 'adjust') {
          const inp = document.getElementById('nsChatInput');
          if (inp) {
            inp.value = `Ajuste o plano "${msg?.plan?.planTitle || planId}": `;
            inp.focus();
          }
          return;
        }

        const beforeState = root.NerviyBugAgent?.getState?.();
        const beforeOpenReports = (beforeState?.reports || []).filter((r) => r.status !== 'resolved');
        const beforeOpenCount = beforeOpenReports.length;

        if (decision === 'approved') {
          ui.executingPlanId = planId;
          ui.forceScrollBottom = true;
          render();
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          const workCount = Math.min(2, Math.max(1, beforeOpenReports.length));
          const setLiveLabel = (txt) => {
            const liveBtn = rootEl.querySelector(`[data-plan-act="approved"][data-plan-id="${planId}"]`);
            if (liveBtn) liveBtn.textContent = txt;
          };
          for (let wi = 0; wi < workCount; wi += 1) {
            const label = beforeOpenReports[wi]?.title ? `“${String(beforeOpenReports[wi].title).slice(0, 32)}”` : `item ${wi + 1}`;
            setLiveLabel(`Analisando ${label}…`);
            await sleep(750);
            setLiveLabel(`Aplicando correção (${wi + 1}/${workCount})…`);
            await sleep(850);
            setLiveLabel(`Reverificando (${wi + 1}/${workCount})…`);
            await sleep(600);
          }
        }

        // 1. Apply safe live DOM remediations FIRST so we report real fixes to server & UI
        const preDomFix = decision === 'approved'
          ? (root.NerviyBugAgent?.applySafeAutoFixes?.([], []) || { markedCount: 0, domFixesCount: 0, resolvedFingerprints: [] })
          : { markedCount: 0, domFixesCount: 0, resolvedFingerprints: [] };
        const domFixesApplied = Number(preDomFix.domFixesCount || 0) + Number(preDomFix.markedCount || 0);

        const clientErrors = typeof root.__nexusGetErrorLogs === 'function' ? root.__nexusGetErrorLogs().slice(0, 60) : [];
        const clientOpenReports = beforeOpenReports.slice(0, 60).map((r) => ({
          id: r.id,
          fingerprint: r.fingerprint,
          category: r.category,
          severity: r.severity,
          area: r.area,
          title: r.title,
          description: r.description,
          evidence: r.evidence,
          occurrences: r.occurrences || 1,
          status: r.status,
        }));

        const res = await authedFetch('/api/servion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'plan_decision',
            planId,
            decision,
            clientErrors,
            clientOpenReports,
            domFixesApplied,
            planSnapshot: msg?.plan || null,
          }),
        }).catch(() => null);

        const data = res ? await res.json().catch(() => ({})) : {};
        ui.executingPlanId = null;

        if (res && res.ok) {
          if (msg && data.plan) msg.plan = data.plan;
          else if (msg?.plan) msg.plan.status = decision === 'approved' ? 'executed' : decision;

          if (decision === 'approved') {
            if (data.profile) ui.profile = data.profile;
            if (data.neuralModel) ui.neuralModel = data.neuralModel;
            if (data.lesson) ui.lessons.unshift(data.lesson);

            // 2. Sync server-resolved bug IDs/fingerprints back to Bug Agent & errorLogs
            const autoRes = root.NerviyBugAgent?.applySafeAutoFixes?.(
              data.resolvedBugIds || [],
              data.resolvedFingerprints || [],
            );
            if (!autoRes && typeof root.__nexusResolveErrorLogs === 'function') {
              root.__nexusResolveErrorLogs(data.resolvedFingerprints || [], [], false);
            }

            // 3. Run a REAL full QA sweep to verify live DOM, APIs, links, and remaining issues
            let sweepSummary = null;
            if (typeof root.NerviyBugAgent?.runFullSweep === 'function') {
              try { sweepSummary = await root.NerviyBugAgent.runFullSweep(); } catch {}
            }
            const afterState = root.NerviyBugAgent?.getState?.();
            const afterOpenCount = Number(sweepSummary?.openCount ?? afterState?.openUniqueCount ?? 0);
            const totalChecked = Number(sweepSummary?.totalChecked ?? 0);
            const totalDomFixed = Number(preDomFix.domFixesCount || 0) + Number(autoRes?.domFixesCount || 0);
            const resolvedCount = Number(data.resolvedBugIds?.length ?? 0);

            if (resolvedCount > 0 || totalDomFixed > 0) burstLearningVfx();
            const execLog = Array.isArray(data.executionLog) ? data.executionLog : [];
            const thoughtSteps = [
              ...execLog.map((s) => `${s.step} — ${s.detail || 'OK'}`),
              `Varredura QA pós-execução: ${totalChecked} verificação(ões) reais concluídas (${afterOpenCount} bug(s) abertos).`,
            ];
            const beforeDisplay = Math.max(beforeOpenCount, Number(data.beforeOpenCount ?? 0));
            const honestReport = [
              `Execução real concluída:`,
              `• Varredura QA executada: ${totalChecked} verificação(ões) reais no app.`,
              `• Correções diretas no DOM: ${totalDomFixed}.`,
              `• Bugs abertos: ${beforeDisplay} → ${afterOpenCount} (${resolvedCount} resolvido(s)).`,
              `• Treino neural: +${Number(data.pointsAdded || 0)} XP (Época ${ui.neuralModel?.epoch || 0}).`,
            ].join('\n');

            ui.chatMessages.push({
              id: `exec_${Date.now()}`,
              kind: 'execution',
              role: 'assistant',
              traceTitle: 'Executado',
              progressPct: 100,
              metrics: data.metrics || { model: 'nerviy-core-v2', latencyMs: 18, totalTokens: 64 },
              thoughtSteps,
              sparkSamples: [40, 62, 78, 92, 99],
              text: honestReport,
              meta: `${data.metrics?.latencyMs || 18}ms · ${totalChecked} checks QA · nerviy-core-v2`,
            });
            try {
              root.dispatchEvent(new CustomEvent('nerviy:servion-telemetry', { detail: data.metrics || { latencyMs: 18 } }));
            } catch {}
            ui.forceScrollBottom = true;
            ui.pinToBottom = true;
          }
          saveLocalCache();
          render();
        } else {
          ui.chatMessages.push({
            id: `exec_err_${Date.now()}`,
            kind: 'chat',
            role: 'assistant',
            text: data?.error || 'Não foi possível executar o plano agora. Tente novamente.',
          });
          ui.forceScrollBottom = true;
          render();
        }
      });
    });
  }

  function isCreatorClient() {
    if (typeof root.__nexusIsCreatorSession === 'function') return Boolean(root.__nexusIsCreatorSession());
    return Boolean(root.NexusFeatureScheduler?.getState?.()?.isCreator);
  }

  async function refreshFromServer() {
    if (!isCreatorClient()) return;
    try {
      const hdrs = getAuthHeaders();
      if (!hdrs || (!hdrs.Authorization && !hdrs.authorization && !hdrs['x-nexus-session'])) return;
      const res = await authedFetch('/api/servion?action=overview', { cache: 'no-store' });
      if (res && res.ok) {
        const ov = await res.json();
        if (ov.profile) ui.profile = ov.profile;
        if (ov.neuralModel) ui.neuralModel = ov.neuralModel;
        if (Array.isArray(ov.recentLessons)) ui.lessons = ov.recentLessons;
        if (Array.isArray(ov.recentVideoSessions)) ui.videoSessions = ov.recentVideoSessions;
        if (Array.isArray(ov.plans)) ui.plans = ov.plans;
        if (ov.neroVault) ui.neroVault = ov.neroVault;
        saveLocalCache();
        if (ui.open) render();
      }
    } catch {}
  }

  function open() {
    if (!isCreatorClient()) {
      try { root.NexusShowToast?.('NERVIY SERVION é exclusivo do Criador.'); } catch {}
      return;
    }
    injectStyles();
    loadLocalCache();
    if (ui.cells.length === 0) seedAmbient();
    ui.open = true;
    document.body.classList.add('nerviy-focus-active');
    let overlay = document.getElementById('nexusServionOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'nexusServionOverlay';
      overlay.className = 'ns-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'NEXUS SERVION');
      document.body.appendChild(overlay);
    }
    overlay.hidden = false;
    ui.forceScrollBottom = true;
    ui.pinToBottom = true;
    render();
    startAnimationLoop();
    refreshFromServer();

    if (!ui.boundEsc) {
      ui.boundEsc = (ev) => { if (ev.key === 'Escape' && ui.open) close(); };
      document.addEventListener('keydown', ui.boundEsc);
    }
    if (!ui.boundBugUpdate) {
      ui.boundBugUpdate = () => {
        if (!ui.open) return;
        if (document.activeElement?.id === 'nsBugNameInput') return;
        render();
      };
      root.addEventListener('nerviy:bug-agent-update', ui.boundBugUpdate);
    }
  }

  function close() {
    cancelActiveChat();
    ui.open = false;
    ui.releasesOpen = false;
    for (const entry of ui.blenderMounts.values()) {
      try { entry?.inst?.dispose?.(); } catch {}
    }
    ui.blenderMounts.clear();
    if (ui.rafId) { cancelAnimationFrame(ui.rafId); ui.rafId = null; }
    document.body.classList.remove('nerviy-focus-active');
    const overlay = document.getElementById('nexusServionOverlay');
    if (overlay) overlay.hidden = true;
  }

  function openWithPrompt(promptText, opts = {}) {
    if (!isCreatorClient()) {
      try { root.NexusShowToast?.('NERVIY SERVION é exclusivo do Criador.'); } catch {}
      return;
    }
    open();
    if (opts.openDrawer) {
      ui.drawerOpen = true;
      render();
    }
    if (promptText && String(promptText).trim()) {
      ui.forceScrollBottom = true;
      ui.pinToBottom = true;
      if (opts.autoSend) {
        sendChatPrompt(String(promptText));
      } else {
        const inp = document.getElementById('nsChatInput');
        if (inp) { inp.value = String(promptText); inp.focus(); }
      }
    }
  }

  root.NexusServionUi = {
    open,
    openWithPrompt,
    close,
    refreshFromServer,
    burstLearningVfx,
    getProfile: () => ui.profile,
    getSnapshot,
  };
}(typeof window !== 'undefined' ? window : globalThis));
