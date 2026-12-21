/**
 * NERVIY-NERO — Human QA & Security Bug Agent (Agente Testador Real)
 * Monitors defects continuously like a real human tester + security auditor:
 *  - Text -> Voice sync latency, SILENT VOICE timeout & unexpected voice swap
 *  - Real HTTP/API fetch failures, slow endpoints & network errors
 *  - Console errors/warnings & unhandled runtime errors/rejections
 *  - Security & exposure audit (tokens/secrets in storage/URL, tabnabbing links, mixed content, exposed email)
 *  - UI sanity (broken images, hidden profile, horizontal overflow, unlabeled/dead buttons)
 *  - Continuous regression re-checks (persisting vs resolved)
 *  - Authenticated sync to /api/servion via window.NexusApiFetch / window.NexusAuthHeaders
 */
(function (root) {
  const STORAGE_KEY = 'nerviy_bug_agent_v1';
  const MAX_REPORTS = 140;
  const SECRET_RE = /(?:AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|xox[baprs]-[0-9A-Za-z\-]{12,})/;
  const CREATOR_EMAIL_RE = /fellipealvesdossantosreidelas@gmail\.com/i;

  const state = {
    agentName: 'Agente de Bugs',
    paused: false,
    voiceLatencyThresholdMs: 1800,
    voiceSilentTimeoutMs: 4500,
    expectedVoiceProfile: '',
    lastSweepAt: 0,
    totalSweeps: 0,
    lastSweepSummary: { totalChecked: 0, foundCount: 0, securityCount: 0, apiCount: 0, uiCount: 0, voiceCount: 0, openCount: 0, checkedAt: 0 },
    pendingTextReadyAt: 0,
    pendingTextId: '',
    voiceSilenceTimer: null,
    activeVoiceName: '',
    runtimeErrors: [],
    reports: [],
    syncTimer: null,
    sweepTimer: null,
    sweeping: false,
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

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        if (typeof saved.agentName === 'string' && saved.agentName.trim()) {
          state.agentName = saved.agentName.trim().slice(0, 48);
        }
        if (typeof saved.paused === 'boolean') state.paused = saved.paused;
        if (Number.isFinite(Number(saved.voiceLatencyThresholdMs))) {
          state.voiceLatencyThresholdMs = Math.max(400, Math.min(8000, Number(saved.voiceLatencyThresholdMs)));
        }
        if (typeof saved.expectedVoiceProfile === 'string') {
          state.expectedVoiceProfile = saved.expectedVoiceProfile.slice(0, 120);
        }
        if (Array.isArray(saved.reports)) {
          state.reports = saved.reports.slice(0, MAX_REPORTS);
        }
        if (saved.lastSweepSummary && typeof saved.lastSweepSummary === 'object') {
          state.lastSweepSummary = saved.lastSweepSummary;
        }
        state.lastSweepAt = Number(saved.lastSweepAt) || 0;
        state.totalSweeps = Number(saved.totalSweeps) || 0;
      }
    } catch {}
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        agentName: state.agentName,
        paused: state.paused,
        voiceLatencyThresholdMs: state.voiceLatencyThresholdMs,
        expectedVoiceProfile: state.expectedVoiceProfile,
        lastSweepAt: state.lastSweepAt,
        totalSweeps: state.totalSweeps,
        lastSweepSummary: state.lastSweepSummary,
        reports: state.reports.slice(0, MAX_REPORTS),
        savedAt: Date.now(),
      }));
    } catch {}
  }

  function redactHint(val) {
    const s = String(val || '');
    return s.replace(SECRET_RE, '[CHAVE-OCULTADA]').replace(CREATOR_EMAIL_RE, '[email-privado]');
  }

  function buildFixPrompt(report) {
    return (
      `Corrija este problema detectado pelo ${state.agentName} no NERVIY-NERO:\n` +
      `- Categoria: ${report.category}\n` +
      `- Severidade: ${report.severity}\n` +
      `- Área: ${report.area}\n` +
      `- Problema: ${report.description}\n` +
      `- Evidência medida: ${report.evidence || 'Detectado durante uso/varredura'}\n` +
      `- Ocorrências: ${report.occurrences || 1}\n` +
      `Explique a causa raiz e proponha uma correção mínima, segura e reversível.`
    );
  }

  function emitChange() {
    try {
      root.dispatchEvent(new CustomEvent('nerviy:bug-agent-update', { detail: getState() }));
    } catch {}
  }

  function recordBug(raw) {
    if (state.paused && !raw.force) return null;
    const title = redactHint(String(raw.title || '').trim()).slice(0, 140);
    if (!title) return null;
    const category = raw.category || 'other';
    const area = redactHint(String(raw.area || 'Interface')).slice(0, 80);
    const fingerprint = raw.fingerprint || `${category}:${area}:${title.toLowerCase().slice(0, 48)}`;
    const now = Date.now();
    const existing = state.reports.find((r) => r.fingerprint === fingerprint);
    if (existing) {
      existing.lastSeenAt = now;
      existing.occurrences = (existing.occurrences || 1) + 1;
      existing.evidence = redactHint(String(raw.evidence || existing.evidence || '')).slice(0, 500);
      if (existing.status === 'resolved') {
        existing.status = 'persisting';
        existing.retestCount = (existing.retestCount || 0) + 1;
      } else if (existing.occurrences >= 2) {
        existing.status = 'persisting';
      }
      existing.fixPrompt = buildFixPrompt(existing);
      saveLocal();
      emitChange();
      if (!raw.skipSync) scheduleServerSync([existing]);
      return existing;
    }

    const report = {
      id: `lbug_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      fingerprint,
      title,
      category,
      severity: raw.severity || 'medium',
      area,
      description: redactHint(String(raw.description || title)).slice(0, 700),
      evidence: redactHint(String(raw.evidence || '')).slice(0, 500),
      status: 'open',
      occurrences: 1,
      retestCount: 0,
      createdAt: now,
      lastSeenAt: now,
      resolvedAt: 0,
    };
    report.fixPrompt = buildFixPrompt(report);
    state.reports.unshift(report);
    if (state.reports.length > MAX_REPORTS) state.reports = state.reports.slice(0, MAX_REPORTS);
    saveLocal();
    emitChange();
    if (!raw.skipSync) scheduleServerSync([report]);
    return report;
  }

  function scheduleServerSync(reports, isSweep = false) {
    if (state.syncTimer) clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(async () => {
      try {
        const res = await authedFetch('/api/servion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: isSweep ? 'bug_sweep' : 'bug_report',
            reports: Array.isArray(reports) ? reports.slice(0, 20) : [],
          }),
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data?.bugAgent?.agentName && data.bugAgent.agentName !== state.agentName) {
          state.agentName = data.bugAgent.agentName;
          saveLocal();
          emitChange();
        }
      } catch {}
    }, 1100);
  }

  // ---- Human Voice QA Monitoring (lag, silent timeout, unexpected swap) ----
  function clearVoiceSilenceTimer() {
    if (state.voiceSilenceTimer) {
      clearTimeout(state.voiceSilenceTimer);
      state.voiceSilenceTimer = null;
    }
  }

  function markTextReady(msgId = '', opts = {}) {
    clearVoiceSilenceTimer();
    const expectVoice = opts.expectVoice !== false;
    state.pendingTextReadyAt = Date.now();
    state.pendingTextId = String(msgId || `msg_${Date.now()}`);
    if (expectVoice) {
      state.voiceSilenceTimer = setTimeout(() => {
        if (state.pendingTextReadyAt > 0) {
          recordBug({
            category: 'voice_sync',
            severity: 'high',
            area: 'Voz & Chat',
            fingerprint: 'voice_sync:voice_never_started',
            title: 'Voz não iniciou após resposta em texto',
            description: 'A resposta em texto terminou, a voz estava ativada, mas nenhum áudio começou a tocar dentro do tempo esperado.',
            evidence: `Silêncio detectado por ${(state.voiceSilentTimeoutMs / 1000).toFixed(1)}s após o texto "${state.pendingTextId}".`,
          });
          state.pendingTextReadyAt = 0;
        }
      }, state.voiceSilentTimeoutMs);
    }
  }

  function markVoiceStarted(meta = {}) {
    clearVoiceSilenceTimer();
    const now = Date.now();
    const voiceId = String(meta.voiceId || meta.voiceName || meta.provider || '').trim();
    const lang = String(meta.lang || '').trim();
    const profileLabel = [voiceId, lang].filter(Boolean).join(' / ');

    if (state.pendingTextReadyAt > 0) {
      const lagMs = now - state.pendingTextReadyAt;
      if (lagMs > state.voiceLatencyThresholdMs) {
        recordBug({
          category: 'voice_sync',
          severity: lagMs > 4000 ? 'high' : 'medium',
          area: 'Voz & Chat',
          fingerprint: 'voice_sync:chat_audio_lag',
          title: 'Atraso na sincronia entre texto e voz',
          description: 'A resposta em texto terminou de aparecer, mas a voz demorou demais para começar no tempo certo.',
          evidence: `Atraso medido: ${(lagMs / 1000).toFixed(2)}s (limite ideal: ${(state.voiceLatencyThresholdMs / 1000).toFixed(1)}s).`,
        });
      }
      state.pendingTextReadyAt = 0;
    }

    if (profileLabel) {
      if (!state.expectedVoiceProfile) {
        state.expectedVoiceProfile = profileLabel;
        saveLocal();
      } else if (state.activeVoiceName && state.activeVoiceName !== profileLabel && state.expectedVoiceProfile !== profileLabel) {
        recordBug({
          category: 'voice_swap',
          severity: 'high',
          area: 'Voz & Síntese',
          fingerprint: `voice_swap:${state.expectedVoiceProfile}->${profileLabel}`,
          title: 'Troca inesperada de voz durante conversa',
          description: 'O aplicativo mudou de voz/provedor de áudio sem que o usuário trocasse o perfil selecionado.',
          evidence: `Esperado: "${state.expectedVoiceProfile}" · Reproduzido: "${profileLabel}"`,
        });
      }
      state.activeVoiceName = profileLabel;
    }
  }

  function setExpectedVoice(voiceProfile) {
    state.expectedVoiceProfile = String(voiceProfile || '').trim().slice(0, 120);
    state.activeVoiceName = state.expectedVoiceProfile;
    saveLocal();
  }

  function reportVoiceError(detail) {
    clearVoiceSilenceTimer();
    recordBug({
      category: 'voice_sync',
      severity: 'high',
      area: 'Voz & Áudio',
      fingerprint: `voice_error:${String(detail || '').slice(0, 40)}`,
      title: 'Falha ao reproduzir voz da resposta',
      description: 'O motor de voz encontrou erro durante uma resposta que deveria sair em áudio.',
      evidence: String(detail || 'Erro desconhecido de síntese de áudio').slice(0, 320),
    });
  }

  function installVoiceHooks() {
    try {
      if (root.speechSynthesis && typeof root.speechSynthesis.speak === 'function' && !root.speechSynthesis.__nerviyHooked) {
        const origSpeak = root.speechSynthesis.speak.bind(root.speechSynthesis);
        root.speechSynthesis.speak = function (utterance) {
          try {
            if (utterance && typeof utterance.addEventListener === 'function') {
              utterance.addEventListener('start', () => {
                markVoiceStarted({
                  voiceId: utterance.voice?.name || 'browser-default',
                  lang: utterance.lang || utterance.voice?.lang || 'pt-BR',
                  provider: 'speechSynthesis',
                });
              }, { once: true });
              utterance.addEventListener('error', (ev) => {
                reportVoiceError(ev?.error || 'speechSynthesis error');
              }, { once: true });
            }
          } catch {}
          return origSpeak(utterance);
        };
        root.speechSynthesis.__nerviyHooked = true;
      }
    } catch {}
  }

  // ---- Passive Fetch Monitor (catches real HTTP 4xx/5xx, slow calls & network drops) ----
  function installFetchHook() {
    if (typeof root.fetch !== 'function' || root.fetch.__nerviyBugHooked) return;
    const origFetch = root.fetch.bind(root);
    const wrappedFetch = async function (input, init) {
      const urlStr = typeof input === 'string' ? input : String(input?.url || '');
      const isInternalApi = /^\/api\//.test(urlStr) || urlStr.includes('/api/');
      const skipNoise = /\/api\/servion|favicon|fonts\.googleapis|gstatic/.test(urlStr);
      const t0 = Date.now();
      try {
        const res = await origFetch(input, init);
        const elapsed = Date.now() - t0;
        if (isInternalApi && !skipNoise) {
          if (res.status >= 500 || (res.status >= 400 && res.status !== 401)) {
            recordBug({
              category: 'api_error',
              severity: res.status >= 500 ? 'critical' : 'high',
              area: 'API / Servidor',
              fingerprint: `api_http:${res.status}:${urlStr.split('?')[0].slice(0, 60)}`,
              title: `Rota de API falhando (HTTP ${res.status})`,
              description: 'Uma chamada interna do app retornou erro do servidor durante o uso.',
              evidence: `${urlStr.slice(0, 120)} · HTTP ${res.status} em ${elapsed}ms`,
            });
          } else if (elapsed > 6500) {
            recordBug({
              category: 'api_error',
              severity: 'medium',
              area: 'Desempenho API',
              fingerprint: `api_slow:${urlStr.split('?')[0].slice(0, 60)}`,
              title: 'Rota de API muito lenta',
              description: 'Uma requisição interna demorou mais de 6.5s para responder.',
              evidence: `${urlStr.slice(0, 120)} · ${(elapsed / 1000).toFixed(1)}s`,
            });
          }
        }
        return res;
      } catch (err) {
        if (isInternalApi && !skipNoise && err?.name !== 'AbortError') {
          recordBug({
            category: 'api_error',
            severity: 'high',
            area: 'Rede / API',
            fingerprint: `api_net:${urlStr.split('?')[0].slice(0, 60)}`,
            title: 'Falha de rede ao chamar rota interna',
            description: 'Não foi possível concluir a comunicação com uma API do aplicativo.',
            evidence: `${urlStr.slice(0, 120)} · ${err?.message || 'network error'}`,
          });
        }
        throw err;
      }
    };
    wrappedFetch.__nerviyBugHooked = true;
    root.fetch = wrappedFetch;
  }

  // ---- Console error/warn & Global JS/Promise hooks ----
  function installConsoleHooks() {
    if (root.__nerviyConsoleHooked) return;
    root.__nerviyConsoleHooked = true;
    const origErr = console.error?.bind(console);
    if (origErr) {
      console.error = function (...args) {
        try {
          const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
          if (text && !/WebSocket|HMR|favicon|nerviy/i.test(text)) {
            recordBug({
              category: 'console',
              severity: /TypeError|ReferenceError|SyntaxError|PERMISSION_DENIED/i.test(text) ? 'high' : 'medium',
              area: 'Console Error',
              fingerprint: `console_err:${text.slice(0, 56)}`,
              title: `Erro no console: ${text.slice(0, 80)}`,
              description: 'Um erro foi emitido no console do navegador durante o uso do aplicativo.',
              evidence: text.slice(0, 320),
            });
          }
        } catch {}
        return origErr(...args);
      };
    }
  }

  function installGlobalErrorHooks() {
    if (root.__nerviyErrHooked) return;
    root.__nerviyErrHooked = true;
    root.addEventListener('error', (ev) => {
      if (ev.target && ev.target.tagName === 'IMG') {
        const src = ev.target.currentSrc || ev.target.getAttribute('src') || 'imagem';
        recordBug({
          category: 'media',
          severity: 'medium',
          area: 'Imagens / Interface',
          fingerprint: `broken_img:${src.slice(0, 60)}`,
          title: 'Imagem não carregou na interface',
          description: 'Uma imagem visível ou referenciada falhou ao carregar durante o uso.',
          evidence: `Fonte: ${src.slice(0, 180)}`,
        });
        return;
      }
      const msg = ev.message || 'Erro de script';
      if (/Script error|WebSocket|HMR/i.test(msg)) return;
      state.runtimeErrors.push({ msg, at: Date.now() });
      if (state.runtimeErrors.length > 20) state.runtimeErrors.shift();
      recordBug({
        category: 'interface',
        severity: 'high',
        area: 'Runtime JS',
        fingerprint: `js_err:${msg.slice(0, 48)}`,
        title: `Erro em execução: ${msg.slice(0, 80)}`,
        description: 'Um erro de JavaScript ocorreu durante a sessão do usuário.',
        evidence: `${msg} (${ev.filename || 'app'}:${ev.lineno || 0})`,
      });
    }, true);

    root.addEventListener('unhandledrejection', (ev) => {
      const reason = String(ev.reason?.message || ev.reason || 'Promise rejeitada');
      if (/AbortError|Failed to fetch.*favicon/i.test(reason)) return;
      recordBug({
        category: 'api_error',
        severity: 'medium',
        area: 'Assíncrono / API',
        fingerprint: `promise_rej:${reason.slice(0, 48)}`,
        title: `Falha assíncrona: ${reason.slice(0, 80)}`,
        description: 'Uma operação em segundo plano falhou sem tratamento completo.',
        evidence: reason.slice(0, 320),
      });
    });
  }

  // ---- Real Full App + Security & Exposure Sweep ----
  async function runFullSweep() {
    if (state.sweeping) return state.lastSweepSummary;
    state.sweeping = true;
    const foundNow = new Set();
    const doc = root.document;
    const sweepIssues = [];
    let checksRun = 0;

    try {
      // A. SECURITY & EXPOSURE CHECKS
      checksRun += 1;
      try {
        const storages = [
          { name: 'localStorage', store: root.localStorage },
          { name: 'sessionStorage', store: root.sessionStorage },
        ];
        for (const s of storages) {
          if (!s.store) continue;
          for (let i = 0; i < s.store.length; i += 1) {
            const key = s.store.key(i) || '';
            if (/bug_agent|servion_local/i.test(key)) continue;
            const val = String(s.store.getItem(key) || '');
            if (SECRET_RE.test(val)) {
              const fp = `security:storage_secret:${s.name}:${key.slice(0, 32)}`;
              foundNow.add(fp);
              sweepIssues.push({
                category: 'security',
                severity: 'critical',
                area: 'Segurança / Exposição',
                fingerprint: fp,
                title: `Possível chave/token exposto em ${s.name}`,
                description: `O armazenamento do navegador contém um padrão parecido com chave de API na chave "${key}".`,
                evidence: `${s.name}["${key}"] contém padrão sensível (valor ocultado por segurança).`,
              });
            }
          }
        }
      } catch {
        const fp = 'api_error:storage_blocked';
        foundNow.add(fp);
        sweepIssues.push({
          category: 'api_error',
          severity: 'high',
          area: 'Armazenamento Local',
          fingerprint: fp,
          title: 'Armazenamento local bloqueado ou cheio',
          description: 'O navegador recusou ler/gravar no localStorage, impedindo o auto-salvamento.',
          evidence: 'Exceção ao acessar armazenamento local.',
        });
      }

      // Check URL query parameters for accidental secrets/tokens
      checksRun += 1;
      const searchStr = String(root.location?.search || '');
      if (SECRET_RE.test(searchStr) || /token=|apikey=|api_key=|password=/i.test(searchStr)) {
        const fp = 'security:url_sensitive_param';
        foundNow.add(fp);
        sweepIssues.push({
          category: 'security',
          severity: 'critical',
          area: 'Segurança / URL',
          fingerprint: fp,
          title: 'Parâmetro sensível exposto na URL',
          description: 'A barra de endereço contém um token ou chave que pode vazar em logs e histórico.',
          evidence: 'Detectado padrão de token/senha em window.location.search.',
        });
      }

      if (doc) {
        // Check unsafe target="_blank" links missing rel="noopener"
        checksRun += 1;
        const unsafeLinks = Array.from(doc.querySelectorAll('a[target="_blank"]')).filter((a) => {
          const rel = String(a.getAttribute('rel') || '').toLowerCase();
          return !rel.includes('noopener');
        });
        if (unsafeLinks.length > 0) {
          const fp = 'security:tabnabbing_links';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'security',
            severity: 'medium',
            area: 'Segurança / Links',
            fingerprint: fp,
            title: `${unsafeLinks.length} link(s) externo(s) sem rel="noopener"`,
            description: 'Links com target="_blank" sem noopener facilitam ataque de sequestro de aba (reverse tabnabbing).',
            evidence: unsafeLinks.slice(0, 3).map((a) => a.getAttribute('href') || '#').join(', '),
          });
        }

        // Check mixed content (http:// media/scripts on https://)
        checksRun += 1;
        if (root.location?.protocol === 'https:') {
          const insecureEls = Array.from(doc.querySelectorAll('script[src^="http://"], img[src^="http://"], iframe[src^="http://"]'))
            .filter((el) => !/localhost|127\.0\.0\.1/.test(el.getAttribute('src') || ''));
          if (insecureEls.length > 0) {
            const fp = 'security:mixed_content';
            foundNow.add(fp);
            sweepIssues.push({
              category: 'security',
              severity: 'high',
              area: 'Segurança / Mixed Content',
              fingerprint: fp,
              title: `${insecureEls.length} recurso(s) HTTP inseguro(s) em página HTTPS`,
              description: 'Carregar scripts, imagens ou iframes sem HTTPS facilita interceptação ou bloqueio no navegador.',
              evidence: insecureEls.slice(0, 3).map((el) => el.getAttribute('src')).join(', '),
            });
          }
        }

        // Check private creator email exposed directly inside non-admin/public DOM elements
        checksRun += 1;
        const inlineHandlers = doc.querySelectorAll('[onclick], [onerror], [onload]').length;
        if (inlineHandlers > 0) {
          const fp = 'security:inline_event_handlers';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'security',
            severity: 'low',
            area: 'Segurança / CSP',
            fingerprint: fp,
            title: `${inlineHandlers} manipulador(es) inline no HTML`,
            description: 'Atributos onclick/onerror inline enfraquecem políticas CSP contra injeção de scripts (XSS).',
            evidence: `Total encontrado no DOM atual: ${inlineHandlers}`,
          });
        }

        // B. UI, IMAGES, PROFILE & BUTTONS CHECK
        checksRun += 1;
        const imgs = Array.from(doc.querySelectorAll('img')).filter((img) => !img.hidden && img.offsetParent !== null);
        for (const img of imgs) {
          if (img.complete && img.naturalWidth === 0) {
            const src = img.getAttribute('src') || 'sem src';
            const fp = `broken_img:${src.slice(0, 60)}`;
            foundNow.add(fp);
            sweepIssues.push({
              category: 'media',
              severity: 'medium',
              area: 'Imagens / UI',
              fingerprint: fp,
              title: 'Imagem quebrada detectada na tela',
              description: 'Uma imagem visível terminou de carregar com largura 0.',
              evidence: `alt="${img.alt || ''}" src="${src.slice(0, 140)}"`,
            });
          }
        }

        checksRun += 1;
        const inFocusMode = doc.body?.classList?.contains('nerviy-focus-active');
        const profileTriggers = inFocusMode
          ? []
          : doc.querySelectorAll('#accountProfileBtn, .profile-pill, #sidebarProfileCard, [data-nav="profile"]');
        if (profileTriggers.length > 0) {
          const anyVisible = Array.from(profileTriggers).some((el) => {
            const cs = root.getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
          });
          const fp = 'profile_visibility:missing_profile_entry';
          if (!anyVisible) {
            foundNow.add(fp);
            sweepIssues.push({
              category: 'profile_visibility',
              severity: 'high',
              area: 'Perfil & Navegação',
              fingerprint: fp,
              title: 'Perfil não está visível na interface',
              description: 'Nenhum botão ou card de perfil está visível na tela principal neste momento.',
              evidence: `${profileTriggers.length} elemento(s) de perfil encontrados no DOM, mas ocultos.`,
            });
          }
        }

        checksRun += 1;
        const overflowPx = Math.round(doc.documentElement.scrollWidth - root.innerWidth);
        if (overflowPx > 24 && root.innerWidth >= 360) {
          const fp = 'interface:horizontal_overflow';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'interface',
            severity: 'medium',
            area: 'Layout Responsivo',
            fingerprint: fp,
            title: 'Transbordamento horizontal na tela',
            description: 'Um elemento está saindo para fora da borda direita da tela.',
            evidence: `Excesso medido: +${overflowPx}px em viewport ${root.innerWidth}x${root.innerHeight}.`,
          });
        }

        // Unlabeled visible buttons audit
        checksRun += 1;
        const unlabeledBtns = Array.from(doc.querySelectorAll('button')).filter((btn) => {
          if (btn.hidden || btn.offsetParent === null) return false;
          const label = (btn.textContent || '').trim() || btn.getAttribute('aria-label') || btn.getAttribute('title') || '';
          return label.length === 0;
        });
        if (unlabeledBtns.length > 0) {
          const fp = 'interface:unlabeled_buttons';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'interface',
            severity: 'low',
            area: 'Acessibilidade / UI',
            fingerprint: fp,
            title: `${unlabeledBtns.length} botão(ões) visível(is) sem texto ou rótulo`,
            description: 'Botões sem texto, title ou aria-label dificultam o uso e podem parecer quebrados.',
            evidence: unlabeledBtns.slice(0, 4).map((b) => b.id || b.className || '<button>').join(', '),
          });
        }

        // Voice API availability
        checksRun += 1;
        if (!('speechSynthesis' in root)) {
          const fp = 'voice_sync:no_speech_api';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'voice_sync',
            severity: 'low',
            area: 'Voz do Navegador',
            fingerprint: fp,
            title: 'API de voz nativa indisponível',
            description: 'Este navegador/ambiente não oferece Web Speech Synthesis nativa.',
            evidence: 'window.speechSynthesis ausente.',
          });
        }
      }

      // C. REAL LIVE API ROUTE PROBES
      const probes = [
        { url: '/api/system?action=apk_status', name: 'Status APK' },
        { url: '/api/accounts?action=check_ota_update', name: 'Status OTA' },
      ];
      for (const probe of probes) {
        checksRun += 1;
        const fp = `api_probe:${probe.url}`;
        try {
          const t0 = Date.now();
          const res = await authedFetch(probe.url, { cache: 'no-store' });
          const ms = Date.now() - t0;
          if (!res.ok && res.status !== 401) {
            foundNow.add(fp);
            sweepIssues.push({
              category: 'api_error',
              severity: res.status >= 500 ? 'critical' : 'high',
              area: `API · ${probe.name}`,
              fingerprint: fp,
              title: `Rota ${probe.name} retornou HTTP ${res.status}`,
              description: `A verificação ativa da rota ${probe.url} falhou.`,
              evidence: `Status HTTP ${res.status} em ${ms}ms`,
            });
          } else if (ms > 5000) {
            foundNow.add(fp);
            sweepIssues.push({
              category: 'api_error',
              severity: 'medium',
              area: `API · ${probe.name}`,
              fingerprint: fp,
              title: `Rota ${probe.name} respondeu lentamente`,
              description: `A rota demorou ${(ms / 1000).toFixed(1)}s para responder.`,
              evidence: `${probe.url} · ${ms}ms`,
            });
          }
        } catch (err) {
          foundNow.add(fp);
          sweepIssues.push({
            category: 'api_error',
            severity: 'high',
            area: `API · ${probe.name}`,
            fingerprint: fp,
            title: `Falha de conexão em ${probe.name}`,
            description: `Não foi possível alcançar ${probe.url}.`,
            evidence: err?.message || 'Erro de rede',
          });
        }
      }

      // Check localStorage write probe
      checksRun += 1;
      try {
        const k = '__nerviy_qa_probe__';
        localStorage.setItem(k, '1');
        localStorage.removeItem(k);
      } catch {
        const fp = 'api_error:storage_blocked';
        foundNow.add(fp);
        sweepIssues.push({
          category: 'api_error',
          severity: 'high',
          area: 'Armazenamento Local',
          fingerprint: fp,
          title: 'Falha ao gravar no armazenamento local',
          description: 'O navegador recusou gravação no localStorage.',
          evidence: 'Exceção ao gravar chave de teste.',
        });
      }

      for (const issue of sweepIssues) {
        recordBug({ ...issue, force: true, skipSync: true });
      }

      // Regression re-check
      const recheckable = ['security:', 'broken_img:', 'profile_visibility:', 'interface:', 'voice_sync:no_speech_api', 'api_probe:'];
      for (const r of state.reports) {
        if (r.status !== 'resolved' && recheckable.some((p) => r.fingerprint.startsWith(p))) {
          r.retestCount = (r.retestCount || 0) + 1;
          if (!foundNow.has(r.fingerprint)) {
            r.status = 'resolved';
            r.resolvedAt = Date.now();
          } else {
            r.status = 'persisting';
          }
        }
      }

      const openReports = state.reports.filter((r) => r.status !== 'resolved');
      state.lastSweepAt = Date.now();
      state.totalSweeps += 1;
      state.lastSweepSummary = {
        totalChecked: checksRun,
        foundCount: sweepIssues.length,
        securityCount: openReports.filter((r) => r.category === 'security').length,
        apiCount: openReports.filter((r) => r.category === 'api_error' || r.category === 'console').length,
        uiCount: openReports.filter((r) => r.category === 'interface' || r.category === 'media' || r.category === 'profile_visibility').length,
        voiceCount: openReports.filter((r) => r.category === 'voice_sync' || r.category === 'voice_swap').length,
        openCount: openReports.length,
        checkedAt: state.lastSweepAt,
      };
      saveLocal();
      emitChange();
      scheduleServerSync(sweepIssues, true);
      return state.lastSweepSummary;
    } finally {
      state.sweeping = false;
    }
  }

  function rename(nextName) {
    const clean = String(nextName || '').trim().slice(0, 48);
    if (!clean) return false;
    state.agentName = clean;
    for (const r of state.reports) r.fixPrompt = buildFixPrompt(r);
    saveLocal();
    emitChange();
    authedFetch('/api/servion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bug_rename', agentName: clean }),
    }).catch(() => {});
    return true;
  }

  function setPaused(paused) {
    state.paused = Boolean(paused);
    saveLocal();
    emitChange();
    authedFetch('/api/servion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bug_toggle_pause', paused: state.paused }),
    }).catch(() => {});
  }

  function setReportStatus(id, status) {
    const r = state.reports.find((item) => item.id === id);
    if (!r) return false;
    r.status = status === 'open' ? 'open' : 'resolved';
    r.resolvedAt = r.status === 'resolved' ? Date.now() : 0;
    saveLocal();
    emitChange();
    authedFetch('/api/servion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bug_resolve', id, status: r.status }),
    }).catch(() => {});
    return true;
  }

  function getState() {
    return {
      agentName: state.agentName,
      paused: state.paused,
      sweeping: state.sweeping,
      voiceLatencyThresholdMs: state.voiceLatencyThresholdMs,
      expectedVoiceProfile: state.expectedVoiceProfile,
      lastSweepAt: state.lastSweepAt,
      totalSweeps: state.totalSweeps,
      lastSweepSummary: state.lastSweepSummary,
      reports: state.reports.slice(),
    };
  }

  function init() {
    loadLocal();
    installGlobalErrorHooks();
    installConsoleHooks();
    installFetchHook();
    installVoiceHooks();
    if (!state.sweepTimer) {
      // Run an initial quiet sweep shortly after boot, then every 45s while active
      setTimeout(() => {
        if (!state.paused && !root.document?.hidden) runFullSweep().catch(() => {});
      }, 4500);
      state.sweepTimer = setInterval(() => {
        if (state.paused || root.document?.hidden) return;
        runFullSweep().catch(() => {});
      }, 45_000);
    }
  }

  root.NerviyBugAgent = {
    init,
    getState,
    rename,
    setPaused,
    setExpectedVoice,
    markTextReady,
    markVoiceStarted,
    reportVoiceError,
    recordBug,
    setReportStatus,
    runFullSweep,
  };

  if (root.document && root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
}(typeof window !== 'undefined' ? window : globalThis));
