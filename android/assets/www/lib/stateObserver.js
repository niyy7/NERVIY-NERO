(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusStateObserver = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const PULSE_STATES = new Set(['busy', 'processing']);

  function isPulsingStatus(status) {
    return PULSE_STATES.has(status);
  }

  function createObserver(options = {}) {
    const nowFn = typeof options.now === 'function'
      ? options.now
      : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
    const tickIntervalMs = Math.max(40, Number(options.tickIntervalMs) || 100);

    const activeRequests = new Map();
    const listeners = new Set();
    let seq = 0;
    let secondaryMode = 'idle';
    let secondaryEnergy = 0;
    let lastLatencyMs = 0;
    let lastError = null;
    let tickTimer = null;

    function computeSnapshot() {
      let hasProcessing = false;
      let latestReq = null;
      let minStart = Infinity;
      const now = nowFn();

      for (const req of activeRequests.values()) {
        if (req.kind === 'processing') hasProcessing = true;
        if (req.startedAt < minStart) minStart = req.startedAt;
        latestReq = req;
      }

      const activeCount = activeRequests.size;
      const status = activeCount === 0 ? 'idle' : (hasProcessing ? 'processing' : 'busy');
      const isPulsing = isPulsingStatus(status);
      const elapsedMs = activeCount > 0 && Number.isFinite(minStart)
        ? Math.max(0, Math.round(now - minStart))
        : 0;

      let globeMode = 'idle';
      let globeEnergy = 0;
      if (status === 'processing') {
        globeMode = 'thinking';
        globeEnergy = Math.max(0.65, secondaryEnergy);
      } else if (status === 'busy') {
        globeMode = 'thinking';
        globeEnergy = 0.45;
      } else if (secondaryMode === 'speaking' || secondaryMode === 'listening') {
        globeMode = secondaryMode;
        globeEnergy = secondaryEnergy;
      }

      return {
        status,
        isPulsing,
        activeCount,
        activeSource: latestReq ? latestReq.source : null,
        activeAgent: latestReq ? latestReq.agentId : null,
        elapsedMs,
        lastLatencyMs,
        globeMode,
        globeEnergy,
        secondaryMode,
        lastError,
        updatedAt: Math.round(now),
      };
    }

    function notify() {
      const snap = computeSnapshot();
      for (const fn of listeners) {
        try {
          fn(snap);
        } catch {
          // Isolate observer subscriber errors so telemetry stays consistent
        }
      }
      return snap;
    }

    function ensureTicker() {
      if (activeRequests.size > 0 && !tickTimer) {
        tickTimer = setInterval(() => {
          if (activeRequests.size === 0) {
            clearInterval(tickTimer);
            tickTimer = null;
            return;
          }
          notify();
        }, tickIntervalMs);
      } else if (activeRequests.size === 0 && tickTimer) {
        clearInterval(tickTimer);
        tickTimer = null;
      }
    }

    function beginRequest(meta = {}) {
      const token = `req-${++seq}`;
      const kind = meta.kind === 'processing' ? 'processing' : 'busy';
      activeRequests.set(token, {
        token,
        source: String(meta.source || 'api'),
        kind,
        agentId: meta.agentId || null,
        startedAt: nowFn(),
      });
      if (meta.clearError !== false) {
        lastError = null;
      }
      ensureTicker();
      notify();
      return token;
    }

    function endRequest(token, outcome = {}) {
      const req = activeRequests.get(token);
      if (!req) return computeSnapshot();
      activeRequests.delete(token);

      if (typeof outcome.latencyMs === 'number' && Number.isFinite(outcome.latencyMs)) {
        lastLatencyMs = Math.max(1, Math.round(outcome.latencyMs));
      } else {
        lastLatencyMs = Math.max(1, Math.round(nowFn() - req.startedAt));
      }

      if (outcome.error) {
        lastError = String(outcome.error);
      }

      ensureTicker();
      return notify();
    }

    async function track(meta, asyncFn) {
      const token = beginRequest(meta);
      try {
        const result = await asyncFn(token);
        const explicitMs = result && typeof result === 'object' && typeof result.elapsedMs === 'number'
          ? result.elapsedMs
          : null;
        endRequest(token, { latencyMs: explicitMs });
        return result;
      } catch (err) {
        endRequest(token, { error: err?.message || 'Erro de requisição' });
        throw err;
      }
    }

    function setSecondaryMode(mode = 'idle', energy = 0) {
      const normalized = ['speaking', 'listening', 'idle'].includes(mode) ? mode : 'idle';
      secondaryMode = normalized;
      secondaryEnergy = normalized === 'idle' ? 0 : Math.max(0, Math.min(1, Number(energy) || 0));
      return notify();
    }

    function subscribe(fn, opts = {}) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      if (opts.emitInitial !== false) {
        fn(computeSnapshot());
      }
      return () => {
        listeners.delete(fn);
      };
    }

    function destroy() {
      activeRequests.clear();
      ensureTicker();
      listeners.clear();
    }

    return {
      beginRequest,
      endRequest,
      track,
      setSecondaryMode,
      getSnapshot: computeSnapshot,
      subscribe,
      destroy,
    };
  }

  return {
    PULSE_STATES: ['busy', 'processing'],
    isPulsingStatus,
    createObserver,
  };
}));
