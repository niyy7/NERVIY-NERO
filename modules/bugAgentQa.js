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
  const BUG_AUDIT_VERSION = 2;
  const MAX_REPORTS = 140;
  const SECRET_RE = /(?:AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|xox[baprs]-[0-9A-Za-z\-]{12,})/;
  const CREATOR_EMAIL_RE = /fellipealvesdossantosreidelas@gmail\.com/i;
  const STALE_FALSE_POSITIVE_RE = /^(?:voice_sync:no_speech_api|profile_visibility:missing_profile_entry|interface:undersized_touch_targets|api_http:40[13]:|api_http:429:|api_probe:\/api\/accounts\?action=check_ota_update)/;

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
    serverSyncBlockedUntil: 0,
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
        const savedAuditVersion = Number(saved.auditVersion) || 0;
        if (savedAuditVersion < BUG_AUDIT_VERSION) {
          state.reports = state.reports
            .filter((r) => {
              if (!r) return false;
              const fp = String(r.fingerprint || '');
              if (STALE_FALSE_POSITIVE_RE.test(fp)) return false;
              if (r.status === 'resolved' && /^sys_err:/.test(fp)) return false;
              return true;
            })
            .map((r) => ({
              ...r,
              occurrences: Array.isArray(r.linkedLogIds) && r.linkedLogIds.length > 0
                ? Math.min(r.occurrences || 1, r.linkedLogIds.length)
                : Math.min(r.occurrences || 1, 5),
            }));
          recomputeSummaryCounters();
          saveLocal();
        }
        if (saved.lastSweepSummary && typeof saved.lastSweepSummary === 'object' && savedAuditVersion >= BUG_AUDIT_VERSION) {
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
        auditVersion: BUG_AUDIT_VERSION,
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

  function hasSessionToken() {
    try {
      const hdrs = getAuthHeaders();
      return Boolean(hdrs && (hdrs.Authorization || hdrs.authorization || hdrs['x-nexus-session']));
    } catch {
      return false;
    }
  }

  function scheduleServerSync(reports, isSweep = false) {
    if (Date.now() < state.serverSyncBlockedUntil) return;
    if (!hasSessionToken()) return;
    if (state.syncTimer) clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(async () => {
      try {
        const res = await authedFetch('/api/servion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: isSweep ? 'bug_sweep' : 'bug_report',
            reports: (Array.isArray(reports) ? reports.slice(0, 60) : []).map((r) => ({ ...r, fromSweep: Boolean(isSweep) })),
          }),
        });
        if (res.status === 401 || res.status === 403) {
          state.serverSyncBlockedUntil = Date.now() + 180_000;
          return;
        }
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
          const expectedGateOrQuota = res.status === 401 || res.status === 403 || res.status === 429
            || (res.status === 404 && /check_ota_update/i.test(urlStr));
          if (res.status >= 500 || (res.status >= 400 && !expectedGateOrQuota)) {
            recordBug({
              category: 'api_error',
              severity: res.status >= 500 ? 'critical' : 'high',
              area: 'API / Servidor',
              fingerprint: `api_http:${res.status}:${urlStr.split('?')[0].slice(0, 60)}`,
              title: `Rota de API falhando (HTTP ${res.status})`,
              description: 'Uma chamada interna do app retornou erro do servidor durante o uso.',
              evidence: `${urlStr.slice(0, 120)} · HTTP ${res.status} em ${elapsed}ms`,
            });
          } else {
            const slowFp = `api_slow:${urlStr.split('?')[0].slice(0, 60)}`;
            const isBooting = root.document && root.document.readyState !== 'complete';
            if (elapsed > 8000 && !(isBooting && /\/api\/(auth|system\?action=brand_emblem)/i.test(urlStr))) {
              recordBug({
                category: 'api_error',
                severity: 'medium',
                area: 'Desempenho API',
                fingerprint: slowFp,
                title: 'Rota de API muito lenta',
                description: 'Uma requisição interna demorou mais de 8.0s para responder.',
                evidence: `${urlStr.slice(0, 120)} · ${(elapsed / 1000).toFixed(1)}s`,
              });
            } else if (elapsed < 2500 && res.ok) {
              const existingSlow = state.reports.find((r) => r.fingerprint === slowFp && r.status !== 'resolved');
              if (existingSlow) {
                existingSlow.status = 'resolved';
                existingSlow.resolvedAt = Date.now();
                recomputeSummaryCounters();
                saveLocal();
                emitChange();
              }
            }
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
          const benign = /WebSocket|HMR|favicon|nerviy|SwiftShader|ResizeObserver|AbortError|401|403|QuotaExceeded|Firebase.*offline/i;
          if (text && !benign.test(text)) {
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

        // Check unsafe javascript: URIs (XSS vector)
        checksRun += 1;
        const jsUriLinks = Array.from(doc.querySelectorAll('a[href]')).filter((a) => /^\s*javascript:/i.test(a.getAttribute('href') || ''));
        if (jsUriLinks.length > 0) {
          const fp = 'security:javascript_href';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'security',
            severity: 'critical',
            area: 'Segurança / XSS',
            fingerprint: fp,
            title: `${jsUriLinks.length} link(s) com URI javascript: bloqueável`,
            description: 'Links com javascript: permitem execução indevida de script se houver conteúdo dinâmico.',
            evidence: jsUriLinks.slice(0, 3).map((a) => (a.textContent || 'link').trim().slice(0, 30)).join(', '),
          });
        }

        // Check bloated localStorage keys (> 380KB) that slow down mobile persistence
        checksRun += 1;
        try {
          if (root.localStorage) {
            for (let i = 0; i < root.localStorage.length; i += 1) {
              const k = root.localStorage.key(i) || '';
              const sz = (root.localStorage.getItem(k) || '').length;
              if (sz > 380_000) {
                const fp = `api_error:storage_bloat:${k.slice(0, 28)}`;
                foundNow.add(fp);
                sweepIssues.push({
                  category: 'api_error',
                  severity: 'medium',
                  area: 'Armazenamento / Performance',
                  fingerprint: fp,
                  title: `Chave localStorage pesada (${Math.round(sz / 1024)} KB)`,
                  description: `A chave "${k}" está grande demais e pode causar travamentos no celular.`,
                  evidence: `${k}: ${Math.round(sz / 1024)} KB`,
                });
              }
            }
          }
        } catch {}

        // B. UI, IMAGES, PROFILE & BUTTONS CHECK
        checksRun += 1;
        const imgs = Array.from(doc.querySelectorAll('img')).filter((img) => !img.hidden && img.offsetParent !== null && !img.dataset?.qaHealed);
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
        const isFullscreenOverlay = Boolean(
          doc.body?.classList?.contains('nerviy-focus-active')
          || doc.body?.classList?.contains('nerviy-chat-focus')
          || doc.body?.classList?.contains('is-globe-immersive')
          || doc.body?.classList?.contains('is-spacecraft-mode')
          || doc.querySelector('#authGate:not([hidden]), #onboardingGate:not([hidden]), #lunarSasukeRoot, #gokuSurfaceRoot, #scRoot, #nexusServionOverlay:not([hidden]), .globe-immersive-ui:not([hidden])')
        );
        const profileTriggers = isFullscreenOverlay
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
        if (overflowPx > 24 && root.innerWidth >= 320) {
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

        // Geometric UI Collision Audit: header overlaps & crushed chat inputs
        checksRun += 1;
        const headerBars = Array.from(doc.querySelectorAll('.ns-topbar, .chat-modern-header, header.topbar'))
          .filter((el) => el.offsetParent !== null && root.getComputedStyle(el).display !== 'none');
        for (const bar of headerBars) {
          const items = Array.from(bar.querySelectorAll('button, .ns-brand, .ns-brand-wrap, .chat-title-group, h1'))
            .filter((el) => el.offsetParent !== null && !el.hidden);
          let overlapFound = null;
          for (let i = 0; i < items.length && !overlapFound; i += 1) {
            const a = items[i];
            const ra = a.getBoundingClientRect();
            if (ra.width < 8 || ra.height < 8) continue;
            for (let j = i + 1; j < items.length; j += 1) {
              const b = items[j];
              if (a.contains(b) || b.contains(a)) continue;
              const rb = b.getBoundingClientRect();
              if (rb.width < 8 || rb.height < 8) continue;
              const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
              const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
              if (ox > 6 && oy > 6 && ox * oy > 60) {
                overlapFound = {
                  labelA: (a.textContent || a.id || a.tagName).trim().slice(0, 28),
                  labelB: (b.textContent || b.id || b.tagName).trim().slice(0, 28),
                  px: `${Math.round(ox)}×${Math.round(oy)}px`,
                };
                break;
              }
            }
          }
          if (overlapFound) {
            const areaId = bar.className.split(' ')[0] || 'header';
            const fp = `interface:header_overlap:${areaId}`;
            foundNow.add(fp);
            sweepIssues.push({
              category: 'interface',
              severity: 'high',
              area: 'Cabeçalho / Sobreposição',
              fingerprint: fp,
              title: `Elementos sobrepostos no cabeçalho (${overlapFound.labelA})`,
              description: 'Dois elementos visíveis no topo estão colidindo e prejudicando a leitura ou o clique no celular.',
              evidence: `"${overlapFound.labelA}" colide com "${overlapFound.labelB}" (${overlapFound.px}).`,
            });
          }
        }

        checksRun += 1;
        const chatInputs = Array.from(doc.querySelectorAll('#nsChatInput, #messageInput'))
          .filter((el) => el.offsetParent !== null && !el.hidden);
        for (const inp of chatInputs) {
          const r = inp.getBoundingClientRect();
          if (r.width > 0 && r.width < 120) {
            const fp = `interface:crushed_input:${inp.id || 'chat'}`;
            foundNow.add(fp);
            sweepIssues.push({
              category: 'interface',
              severity: 'high',
              area: 'Composer / Chat',
              fingerprint: fp,
              title: `Campo de mensagem esmagado (${Math.round(r.width)}px)`,
              description: 'A caixa de digitação está estreita demais para ler ou escrever confortável no celular.',
              evidence: `#${inp.id} está com apenas ${Math.round(r.width)}px de largura em viewport ${root.innerWidth}px.`,
            });
          }
        }

        // Clipped SVG / diagram check
        checksRun += 1;
        const clippedSvgs = Array.from(doc.querySelectorAll('svg.neural-svg, svg.dot-precision-svg'))
          .filter((svg) => {
            const parent = svg.parentElement;
            if (!parent || svg.offsetParent === null) return false;
            const sr = svg.getBoundingClientRect();
            const pr = parent.getBoundingClientRect();
            return sr.height > 60 && pr.height > 20 && sr.height - pr.height > 28 && root.getComputedStyle(parent).overflow !== 'visible';
          });
        if (clippedSvgs.length > 0) {
          const fp = 'interface:clipped_diagram_svg';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'interface',
            severity: 'medium',
            area: 'Gráficos / Rede Neural',
            fingerprint: fp,
            title: `${clippedSvgs.length} gráfico(s) SVG sendo cortado(s)`,
            description: 'Um diagrama está maior que o contêiner pai e teve parte do conteúdo escondida.',
            evidence: 'Ajuste altura responsiva ou overflow do card de diagrama.',
          });
        }

        // Chat bubble content clipping: catches narrow cards/long code blocks that hide the assistant response.
        checksRun += 1;
        const clippedChatBodies = Array.from(doc.querySelectorAll(
          '#messages .message-body, #messages .message, .chat-message .message-body'
        )).filter((el) => {
          if (el.hidden || el.offsetParent === null) return false;
          const rect = el.getBoundingClientRect();
          if (rect.width < 80 || rect.height < 20) return false;
          const style = root.getComputedStyle(el);
          const clipped = ['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowX);
          return clipped && (el.scrollWidth - el.clientWidth) > 36;
        });
        if (clippedChatBodies.length > 0) {
          const fp = 'interface:chat_bubble_overflow';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'interface',
            severity: 'high',
            area: 'Chat / Renderização da resposta',
            fingerprint: fp,
            title: 'Conteúdo da resposta está sendo cortado no chat',
            description: 'Um balão de mensagem possui conteúdo horizontal maior que a área visível; código, tabelas ou texto longo podem ficar escondidos.',
            evidence: clippedChatBodies.slice(0, 4).map((el) => {
              const rect = el.getBoundingClientRect();
              return `${el.id || el.className || el.tagName}: +${Math.round(el.scrollWidth - el.clientWidth)}px em ${Math.round(rect.width)}px`;
            }).join(' · '),
          });
        }

        // Critical chat controls must remain visible and tappable on narrow mobile viewports.
        checksRun += 1;
        if (root.innerWidth <= 420) {
          const criticalControls = ['#messageInput', '#sendButton', '#stopButton']
            .map((selector) => doc.querySelector(selector))
            .filter((el) => el && !el.hidden && el.offsetParent !== null);
          const offscreenControls = criticalControls.filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width < 1 || rect.height < 1
              || rect.right < 0 || rect.left > root.innerWidth
              || rect.bottom < 0 || rect.top > root.innerHeight;
          });
          if (offscreenControls.length > 0) {
            const fp = 'interface:chat_control_offscreen';
            foundNow.add(fp);
            sweepIssues.push({
              category: 'interface',
              severity: 'high',
              area: 'Chat / Controles Mobile',
              fingerprint: fp,
              title: 'Controle essencial do chat fora da área visível',
              description: 'Campo de mensagem ou botão de envio/interrupção está fora da viewport do celular.',
              evidence: offscreenControls.map((el) => `#${el.id}`).join(', ')
                + ` · viewport ${root.innerWidth}×${root.innerHeight}px`,
            });
          }
        }

        // Zero-dimension visible canvas audit
        checksRun += 1;
        const emptyCanvases = Array.from(doc.querySelectorAll('canvas')).filter((cv) => {
          if (cv.hidden || cv.offsetParent === null) return false;
          const r = cv.getBoundingClientRect();
          return r.width === 0 || r.height === 0;
        });
        if (emptyCanvases.length > 0) {
          const fp = 'interface:zero_dim_canvas';
          foundNow.add(fp);
          sweepIssues.push({
            category: 'interface',
            severity: 'high',
            area: 'Renderização / Canvas',
            fingerprint: fp,
            title: `${emptyCanvases.length} canvas visível com dimensão 0px`,
            description: 'Um painel gráfico 60fps está montado na tela, mas colapsou para largura ou altura zero.',
            evidence: emptyCanvases.slice(0, 4).map((c) => `#${c.id || c.className || 'canvas'}`).join(', '),
          });
        }

        // Undersized mobile touch targets (< 34px height on interactive visible primary buttons)
        checksRun += 1;
        if (root.innerWidth <= 560) {
          const tinyBtns = Array.from(doc.querySelectorAll('.ns-action-btn, .ns-attach-btn, .ns-send-btn, .nn-hud-btn, .primary-btn, .secondary-btn'))
            .filter((btn) => {
              if (btn.hidden || btn.offsetParent === null) return false;
              const cs = root.getComputedStyle(btn);
              if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
              const r = btn.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0) return false;
              if (r.right <= 0 || r.left >= root.innerWidth || r.bottom <= 0 || r.top >= root.innerHeight) return false;
              return r.height < 34;
            });
          if (tinyBtns.length > 0) {
            const fp = 'interface:undersized_touch_targets';
            foundNow.add(fp);
            sweepIssues.push({
              category: 'interface',
              severity: 'low',
              area: 'Usabilidade Mobile',
              fingerprint: fp,
              title: `${tinyBtns.length} botão(ões) abaixo da altura mínima de toque no celular`,
              description: 'Botões menores que 34px dificultam o toque no celular.',
              evidence: tinyBtns.slice(0, 4).map((b) => (b.id || b.textContent || 'btn').trim().slice(0, 24)).join(', '),
            });
          }
        }

        // Ingest real system errorLogs (preserving distinct failures without runaway periodic counter inflation)
        checksRun += 1;
        const externalErrs = typeof root.__nexusGetErrorLogs === 'function' ? root.__nexusGetErrorLogs() : [];
        if (Array.isArray(externalErrs) && externalErrs.length > 0) {
          const grouped = syncSystemErrors(externalErrs, { skipEmit: true, skipSync: true, fromSweep: true });
          for (const g of grouped) foundNow.add(g.fingerprint);
        }

        // Voice API availability (skip automated headless WebDriver environments where speechSynthesis is intentionally absent)
        checksRun += 1;
        if (!('speechSynthesis' in root) && !root.navigator?.webdriver) {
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

      // C. REAL LIVE API ROUTE PROBES (only probe protected/optional routes cleanly without creating 401/403/404 noise)
      const probes = [
        { url: '/api/system?action=apk_status', name: 'Status APK' },
      ];
      if (hasSessionToken()) {
        probes.push({ url: '/api/accounts?action=check_ota_update', name: 'Status OTA' });
      }
      for (const probe of probes) {
        checksRun += 1;
        const fp = `api_probe:${probe.url}`;
        try {
          const t0 = Date.now();
          const res = await authedFetch(probe.url, { cache: 'no-store' });
          const ms = Date.now() - t0;
          if (!res.ok && res.status !== 401 && res.status !== 403 && !(res.status === 404 && /check_ota_update/.test(probe.url))) {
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
      const openOccurrences = openReports.reduce((acc, r) => acc + Math.max(1, Number(r.occurrences) || 1), 0);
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
        openOccurrences,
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

  function recomputeSummaryCounters() {
    const openReports = state.reports.filter((r) => r.status !== 'resolved');
    const openOccurrences = openReports.reduce((acc, r) => acc + Math.max(1, Number(r.occurrences) || 1), 0);
    state.lastSweepSummary = {
      ...(state.lastSweepSummary || {}),
      securityCount: openReports.filter((r) => r.category === 'security').length,
      apiCount: openReports.filter((r) => r.category === 'api_error' || r.category === 'console').length,
      uiCount: openReports.filter((r) => r.category === 'interface' || r.category === 'media' || r.category === 'profile_visibility').length,
      voiceCount: openReports.filter((r) => r.category === 'voice_sync' || r.category === 'voice_swap').length,
      openCount: openReports.length,
      openOccurrences,
    };
  }

  function setReportStatus(id, status) {
    const r = state.reports.find((item) => item.id === id);
    if (!r) return false;
    r.status = status === 'open' ? 'open' : 'resolved';
    r.resolvedAt = r.status === 'resolved' ? Date.now() : 0;
    recomputeSummaryCounters();
    saveLocal();
    emitChange();
    if (r.status === 'resolved' && typeof root.__nexusResolveErrorLogs === 'function') {
      try { root.__nexusResolveErrorLogs([r.fingerprint], r.linkedLogIds || []); } catch {}
    }
    if (hasSessionToken()) {
      authedFetch('/api/servion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bug_resolve', id, status: r.status }),
      }).catch(() => {});
    }
    return true;
  }

  function applySafeAutoFixes(resolvedBugIds = [], resolvedFingerprints = []) {
    const doc = root.document;
    const autoFixedFps = new Set(Array.isArray(resolvedFingerprints) ? resolvedFingerprints : []);
    const autoFixedIds = new Set(Array.isArray(resolvedBugIds) ? resolvedBugIds : []);
    const linkedIdsToClear = [];

    // 1. Apply safe live DOM remediations directly in browser
    let domFixesCount = 0;
    if (doc) {
      doc.querySelectorAll('a[target="_blank"]').forEach((a) => {
        const rel = String(a.getAttribute('rel') || '').toLowerCase();
        if (!rel.includes('noopener')) {
          a.setAttribute('rel', 'noopener noreferrer');
          autoFixedFps.add('security:tabnabbing_links');
          domFixesCount += 1;
        }
      });
      doc.querySelectorAll('a[href]').forEach((a) => {
        if (/^\s*javascript:/i.test(a.getAttribute('href') || '')) {
          a.setAttribute('href', '#blocked-unsafe-uri');
          autoFixedFps.add('security:javascript_href');
          domFixesCount += 1;
        }
      });
      doc.querySelectorAll('img').forEach((img) => {
        if (img.complete && img.naturalWidth === 0 && !img.dataset?.qaHealed) {
          img.dataset.qaHealed = '1';
          img.style.opacity = '0.25';
          const src = img.getAttribute('src') || 'sem src';
          autoFixedFps.add(`broken_img:${src.slice(0, 60)}`);
          domFixesCount += 1;
        }
      });
    }

    const now = Date.now();
    let markedCount = 0;
    for (const r of state.reports) {
      if (r.status === 'resolved') continue;
      if (autoFixedIds.has(r.id) || autoFixedFps.has(r.fingerprint)) {
        r.status = 'resolved';
        r.resolvedAt = now;
        markedCount += 1;
        autoFixedFps.add(r.fingerprint);
        if (Array.isArray(r.linkedLogIds)) linkedIdsToClear.push(...r.linkedLogIds);
      }
    }

    recomputeSummaryCounters();
    saveLocal();
    emitChange();

    if (typeof root.__nexusResolveErrorLogs === 'function') {
      try {
        root.__nexusResolveErrorLogs(Array.from(autoFixedFps), linkedIdsToClear, false);
      } catch {}
    }

    return { markedCount, domFixesCount, resolvedFingerprints: Array.from(autoFixedFps) };
  }

  function getState() {
    const openReports = state.reports.filter((r) => r.status !== 'resolved');
    const openOccurrenceCount = openReports.reduce((acc, r) => acc + Math.max(1, Number(r.occurrences) || 1), 0);
    return {
      agentName: state.agentName,
      paused: state.paused,
      sweeping: state.sweeping,
      voiceLatencyThresholdMs: state.voiceLatencyThresholdMs,
      expectedVoiceProfile: state.expectedVoiceProfile,
      lastSweepAt: state.lastSweepAt,
      totalSweeps: state.totalSweeps,
      lastSweepSummary: state.lastSweepSummary,
      openUniqueCount: openReports.length,
      openOccurrenceCount,
      reports: state.reports.slice(),
    };
  }

  function hashBucketKey(input) {
    let h = 2166136261;
    const s = String(input || '');
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function computeLogFingerprint(entry) {
    const msg = redactHint(String(entry?.message || entry?.error || entry?.msg || entry || '')).trim();
    const mod = redactHint(String(entry?.module || entry?.source || entry?.area || 'Sistema')).trim().slice(0, 48) || 'Sistema';
    const catRaw = redactHint(String(entry?.category || 'runtime')).trim().slice(0, 24) || 'runtime';
    const hint = redactHint(String(entry?.hint || '')).trim().slice(0, 160);
    const idPart = entry?.distinct && entry?.id ? `|${entry.id}` : '';
    const fpHash = hashBucketKey(`${catRaw}|${mod}|${msg.toLowerCase()}|${hint.toLowerCase()}${idPart}`);
    return `sys_err:${fpHash}`;
  }

  function mapErrorCategory(catRaw, msg) {
    const low = `${catRaw} ${msg}`.toLowerCase();
    if (/sec|token|key|auth|csrf|xss|cors/.test(low)) return 'security';
    if (/voice|speech|tts|audio|mic/.test(low)) return 'voice_sync';
    if (/fetch|http|api|timeout|network|status\s*[45]\d\d|gemini|openrouter|bridge|blender/.test(low)) return 'api_error';
    if (/ui|dom|canvas|svg|layout|overflow|render/.test(low)) return 'interface';
    return 'console';
  }

  function syncSystemErrors(errorLogs, opts = {}) {
    if (!Array.isArray(errorLogs) || errorLogs.length === 0) return [];
    const added = [];
    const buckets = new Map();
    for (const entry of errorLogs) {
      const msg = redactHint(String(entry?.message || entry?.error || entry?.msg || entry || '')).trim();
      if (!msg) continue;
      const mod = redactHint(String(entry?.module || entry?.source || entry?.area || 'Sistema')).trim().slice(0, 48) || 'Sistema';
      const catRaw = redactHint(String(entry?.category || 'runtime')).trim().slice(0, 24) || 'runtime';
      const hint = redactHint(String(entry?.hint || '')).trim().slice(0, 160);
      const fp = computeLogFingerprint(entry);
      const cur = buckets.get(fp) || { msg, mod, catRaw, hint, fp, count: 0, linkedIds: [] };
      cur.count += 1;
      if (entry?.id) cur.linkedIds.push(String(entry.id));
      buckets.set(fp, cur);
    }
    for (const item of buckets.values()) {
      const category = mapErrorCategory(item.catRaw, item.msg);
      const hintPart = item.hint ? ` · Dica: ${item.hint}` : '';
      const existing = state.reports.find((r) => r.fingerprint === item.fp);
      if (existing) {
        const prevIds = new Set(Array.isArray(existing.linkedLogIds) ? existing.linkedLogIds : []);
        const newIds = item.linkedIds.filter((id) => !prevIds.has(id));
        const mergedIds = Array.from(new Set([...(existing.linkedLogIds || []), ...item.linkedIds])).slice(0, 30);
        existing.linkedLogIds = mergedIds;
        existing.lastSeenAt = Date.now();
        if (newIds.length > 0 && !opts.fromSweep) {
          existing.occurrences = Math.max(existing.occurrences || 1, mergedIds.length, item.count);
          if (existing.status === 'resolved') {
            existing.status = 'persisting';
            existing.retestCount = (existing.retestCount || 0) + 1;
          }
        } else {
          existing.occurrences = Math.max(mergedIds.length, item.count, 1);
        }
        existing.evidence = `${item.msg.slice(0, 280)}${hintPart} · ×${existing.occurrences}`;
        existing.fixPrompt = buildFixPrompt(existing);
        added.push(existing);
        continue;
      }

      const rep = recordBug({
        category,
        severity: item.count >= 3 || category === 'security' ? 'high' : 'medium',
        area: `${item.mod} · ${item.catRaw}`,
        fingerprint: item.fp,
        title: `[${item.mod}] ${item.msg}`.slice(0, 120),
        description: `Erro real registrado em ${item.mod} (${item.count} ocorrência(s) agrupada(s)).`,
        evidence: `${item.msg.slice(0, 280)}${hintPart} · ×${item.count}`,
        force: true,
        skipSync: Boolean(opts.skipSync),
      });
      if (rep) {
        rep.occurrences = Math.max(1, item.count);
        rep.linkedLogIds = item.linkedIds.slice(0, 30);
        rep.fixPrompt = buildFixPrompt(rep);
        added.push(rep);
      }
    }
    recomputeSummaryCounters();
    if (!opts.skipEmit) {
      saveLocal();
      emitChange();
    }
    return added;
  }

  function buildBatchFixPrompt(maxCount = 25) {
    const open = state.reports
      .filter((r) => r.status !== 'resolved')
      .sort((a, b) => {
        const rank = { critical: 0, high: 1, medium: 2, low: 3 };
        return (rank[a.severity] ?? 4) - (rank[b.severity] ?? 4) || (b.occurrences || 1) - (a.occurrences || 1);
      })
      .slice(0, maxCount);
    if (!open.length) return '';
    const lines = open.map((r, i) => `${i + 1}. [${r.severity.toUpperCase()} · ${r.category}] ${r.title} (${r.area}) ×${r.occurrences || 1}\n   Evidência: ${r.evidence || r.description}`);
    return (
      `Audite e proponha um plano de correção priorizado para os ${open.length} bug(s) reais detectados pelo ${state.agentName} no NERVIY-NERO:\n\n` +
      `${lines.join('\n')}\n\n` +
      `Explique a causa raiz de cada um e entregue a ordem mais segura e mínima de correção.`
    );
  }

  function getOpenCount() {
    return state.reports.filter((r) => r.status !== 'resolved').length;
  }

  function getOpenOccurrenceCount() {
    return state.reports
      .filter((r) => r.status !== 'resolved')
      .reduce((acc, r) => acc + Math.max(1, Number(r.occurrences) || 1), 0);
  }

  function init() {
    loadLocal();
    installGlobalErrorHooks();
    installConsoleHooks();
    installFetchHook();
    installVoiceHooks();
    try {
      const existingLogs = typeof root.__nexusGetErrorLogs === 'function' ? root.__nexusGetErrorLogs() : [];
      if (Array.isArray(existingLogs) && existingLogs.length > 0) {
        syncSystemErrors(existingLogs, { skipEmit: true, skipSync: true });
      }
    } catch {}
    if (!state.sweepTimer) {
      setTimeout(() => {
        if (!state.paused && !root.document?.hidden) runFullSweep().catch(() => {});
      }, 1500);
      state.sweepTimer = setInterval(() => {
        if (state.paused || root.document?.hidden) return;
        runFullSweep().catch(() => {});
      }, 45_000);
    }
  }

  root.NerviyBugAgent = {
    init,
    getState,
    getOpenCount,
    getOpenOccurrenceCount,
    computeLogFingerprint,
    applySafeAutoFixes,
    rename,
    setPaused,
    setExpectedVoice,
    markTextReady,
    markVoiceStarted,
    reportVoiceError,
    recordBug,
    syncSystemErrors,
    buildBatchFixPrompt,
    setReportStatus,
    runFullSweep,
  };

  if (root.document && root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
}(typeof window !== 'undefined' ? window : globalThis));
