/**
 * NERVIY-NERO — Pure Cloud Sync Merge & Guard Helpers
 * Shared across Node unit tests and browser/cloud reconciliation logic.
 * - Zero external dependencies
 * - Strict anti-reset merge (never wipes cloud or local records with empty lists)
 * - Safe payload sizing without corrupting JSON via mid-string .slice()
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = mod;
  }
  if (root && typeof root === 'object') {
    root.NexusCloudSyncCore = mod;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function sanitizeDocId(raw, fallbackPrefix = 'doc') {
    const clean = String(raw || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);
    if (clean) return clean;
    return `${fallbackPrefix}_${Date.now().toString(36)}`;
  }

  /**
   * Append-only / upsert-only merge for NERO verified web facts.
   * Never drops existing facts even if incoming array is empty.
   */
  function mergeFactsAppendOnly(existingFacts, incomingFacts) {
    const left = Array.isArray(existingFacts) ? existingFacts.filter((f) => f && f.id && f.summary) : [];
    const right = Array.isArray(incomingFacts) ? incomingFacts.filter((f) => f && f.id && f.summary) : [];
    const byId = new Map();
    for (const f of left) byId.set(String(f.id), f);
    let added = 0;
    let updated = 0;
    for (const f of right) {
      const id = String(f.id);
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, f);
        added += 1;
      } else {
        const prevLen = String(prev.summary || '').length;
        const nextLen = String(f.summary || '').length;
        const prevTs = Number(prev.updatedAt || prev.fetchedAt || 0);
        const nextTs = Number(f.updatedAt || f.fetchedAt || 0);
        if (nextLen > prevLen || nextTs > prevTs) {
          byId.set(id, { ...prev, ...f, fetchedAt: prev.fetchedAt || f.fetchedAt || Date.now() });
          updated += 1;
        }
      }
    }
    const merged = Array.from(byId.values()).sort((a, b) => Number(b.updatedAt || b.fetchedAt || 0) - Number(a.updatedAt || a.fetchedAt || 0));
    return { facts: merged, added, updated };
  }

  /**
   * Safe conversation merge by id. Never deletes existing conversations with an empty list.
   * Keeps the version with newer updatedAt, or more messages on tie.
   */
  function mergeConversationsSafe(existingList, incomingList) {
    const left = Array.isArray(existingList) ? existingList.filter((c) => c && c.id) : [];
    const right = Array.isArray(incomingList) ? incomingList.filter((c) => c && c.id) : [];
    const byId = new Map();
    for (const c of left) byId.set(String(c.id), c);
    for (const c of right) {
      const id = String(c.id);
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, c);
        continue;
      }
      const prevTs = Number(prev.updatedAt || prev.clientUpdatedMs || prev.createdAt || 0);
      const nextTs = Number(c.updatedAt || c.clientUpdatedMs || c.createdAt || 0);
      const prevMsgs = Array.isArray(prev.messages) ? prev.messages.length : 0;
      const nextMsgs = Array.isArray(c.messages) ? c.messages.length : 0;
      if (nextTs > prevTs || (nextTs === prevTs && nextMsgs > prevMsgs)) {
        byId.set(id, c);
      }
    }
    return Array.from(byId.values()).sort((a, b) => Number(b.updatedAt || b.clientUpdatedMs || 0) - Number(a.updatedAt || a.clientUpdatedMs || 0));
  }

  /**
   * Safe custom voices merge by id. Never drops existing voices with an empty array.
   */
  function mergeCustomVoicesSafe(existingList, incomingList) {
    const left = Array.isArray(existingList) ? existingList.filter((v) => v && v.id && v.label) : [];
    const right = Array.isArray(incomingList) ? incomingList.filter((v) => v && v.id && v.label) : [];
    const byId = new Map();
    for (const v of left) byId.set(String(v.id), v);
    for (const v of right) {
      const id = String(v.id);
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, v);
        continue;
      }
      const prevTs = Number(prev.updatedAt || prev.createdAt || 0);
      const nextTs = Number(v.updatedAt || v.createdAt || 0);
      if (nextTs >= prevTs) {
        byId.set(id, { ...prev, ...v });
      }
    }
    return Array.from(byId.values()).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  }

  /**
   * Builds a strictly valid, bounded Firestore conversation document WITHOUT mid-JSON truncation.
   */
  function sanitizeConversationForCloud(conv, ownerId) {
    if (!conv || !conv.id) return null;
    const rawMsgs = Array.isArray(conv.messages) ? conv.messages.slice(-50) : [];
    const messages = rawMsgs.map((m) => {
      const text = String(m?.content ?? m?.text ?? '').slice(0, 6000);
      return {
        id: sanitizeDocId(m?.id || `m_${rawMsgs.indexOf(m)}`, 'msg'),
        role: m?.role === 'user' || m?.role === 'assistant' || m?.role === 'system' ? m.role : 'assistant',
        content: text,
        model: String(m?.model || '').slice(0, 80),
        ts: Number(m?.ts || m?.createdAt || Date.now()) || Date.now(),
        imageOmitted: Boolean(m?.image || m?.images || m?.imageOmitted),
      };
    });

    // Enforce safe total byte/char budget by dropping oldest messages first rather than corrupting JSON
    let totalChars = messages.reduce((acc, m) => acc + m.content.length, 0);
    while (totalChars > 140000 && messages.length > 1) {
      const dropped = messages.shift();
      totalChars -= dropped.content.length;
    }

    return {
      ownerId: sanitizeDocId(ownerId, 'user'),
      convId: sanitizeDocId(conv.id, 'conv'),
      title: String(conv.title || 'Nova conversa').trim().slice(0, 120) || 'Nova conversa',
      projectId: String(conv.projectId || '').slice(0, 80),
      messageCount: messages.length,
      messages,
      clientUpdatedMs: Math.max(0, Number(conv.updatedAt || conv.clientUpdatedMs || conv.createdAt || Date.now()) || Date.now()),
    };
  }

  /**
   * Safely serializes a JS object to JSON string under maxChars without ever producing invalid JSON.
   */
  function safeJsonStringifyBounded(obj, maxChars = 220000) {
    try {
      const full = JSON.stringify(obj ?? {});
      if (full.length <= maxChars) return { json: full, trimmed: false };
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const clone = { ...obj };
        const removable = ['conversations', 'archive', 'milestones', 'cards', 'memory', 'projects', 'missions'];
        for (const key of removable) {
          if (key in clone) {
            delete clone[key];
            const attempt = JSON.stringify(clone);
            if (attempt.length <= maxChars) {
              return { json: attempt, trimmed: true, droppedKey: key };
            }
          }
        }
      }
      return { json: '{}', trimmed: true };
    } catch {
      return { json: '{}', trimmed: true };
    }
  }

  /**
   * Honest sync status resolver — NEVER reports cloud_active unless Firebase Auth is signed in and verified.
   */
  function resolveSyncBadgeState(status = {}, opts = {}) {
    const online = opts.online !== undefined ? Boolean(opts.online) : true;
    if (!online) {
      return {
        mode: 'offline',
        label: 'Offline (local)',
        tone: 'warn',
        detail: 'Sem internet. Alterações salvas neste aparelho e serão enviadas ao reconectar.',
        actionable: false,
      };
    }
    if (status.syncing) {
      return {
        mode: 'syncing',
        label: 'Sincronizando…',
        tone: 'info',
        detail: 'Enviando e mesclando seus dados com o Firestore na nuvem.',
        actionable: false,
      };
    }
    if (status.signedIn && status.emailVerified) {
      if (status.lastError && /quota|permission/i.test(String(status.lastError))) {
        return {
          mode: 'error',
          label: 'Aviso na nuvem',
          tone: 'error',
          detail: String(status.lastError).slice(0, 180),
          actionable: true,
        };
      }
      const timeTxt = status.lastSyncAt
        ? new Date(status.lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        : '';
      return {
        mode: 'cloud',
        label: timeTxt ? `Nuvem · ${timeTxt}` : 'Nuvem ativa',
        tone: 'ok',
        detail: `Sincronizado com ${status.email || 'sua conta Google'} no Firestore.`,
        actionable: true,
      };
    }
    return {
      mode: 'local_only',
      label: 'Apenas local · Conectar Google',
      tone: 'warn',
      detail: 'Seus dados estão apenas neste aparelho. Conecte Google para ativar login permanente e backup na nuvem.',
      actionable: true,
    };
  }

  return {
    sanitizeDocId,
    mergeFactsAppendOnly,
    mergeConversationsSafe,
    mergeCustomVoicesSafe,
    sanitizeConversationForCloud,
    safeJsonStringifyBounded,
    resolveSyncBadgeState,
  };
}));
