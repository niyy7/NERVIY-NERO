/**
 * NERVIY-NERO — /api/servion
 * Backend API for NEXUS SERVION (100% Native Trainable NERVIY Core — Zero Gemini):
 *  - Zeroed Intelligence overview & verified learning persistence
 *  - Native multimodal frame/video analysis with rewind checks & local training
 *  - Creator-only NERVIY self-build planner + live plan execution on approval
 *  - Human QA & Security Bug Agent persistence & synchronized resolution
 *  - Trainable synaptic weights, epochs, accuracy & verified lesson distillation
 */
const crypto = require('node:crypto');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const DurableApi = require('../lib/durableApi');
const ServionCore = require('../lib/nerviyServionCore');
const NerviyNative = require('../lib/nerviyNativeAi');
const NeroVault = require('../lib/neroKnowledgeVault');
const ServionPatch = require('../lib/servionPatchCore');
const { getCurrentUser, checkSameOrigin } = require('./auth');

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    if (body.length > 18_000_000) {
      return { error: 'Payload excede o limite máximo permitido.' };
    }
    try {
      body = JSON.parse(body);
    } catch {
      return { error: 'JSON inválido.' };
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { data: {} };
  }
  return { data: body };
}

function extractImageBlocks(frames) {
  const blocks = [];
  if (!Array.isArray(frames)) return blocks;
  for (const item of frames.slice(0, 6)) {
    const dataUrl = String(item?.dataUrl || item || '');
    const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
    if (!match) continue;
    const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const b64 = match[2];
    if (b64.length > 6_000_000) continue;
    blocks.push({ type: 'image', mime_type: mime, data: b64, dataUrl });
  }
  return blocks;
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/servion', 'http://localhost');
  const action = String(url.searchParams.get('action') || 'overview');
  const currentUser = getCurrentUser(req);

  if (req.method === 'GET') {
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para acessar o NEXUS SERVION.' });
    }
    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    if (!isCreator) {
      return sendJson(res, 403, { error: 'NERVIY SERVION é exclusivo do Criador.' });
    }
    const store = ServionCore.readStore();
    if (action === 'overview') {
      return sendJson(res, 200, {
        ...ServionCore.getPublicOverview(store, { isCreator }),
        neroVault: NeroVault.getVaultSummary(),
      });
    }
    if (action === 'export') {
      return sendJson(res, 200, { ok: true, app: 'NERVIY-NERO', exportedAt: new Date().toISOString(), store, neroVault: NeroVault.readVault() });
    }
    if (action === 'nero_vault_export') {
      const vault = NeroVault.readVault();
      return sendJson(res, 200, { ok: true, vault, summary: NeroVault.getVaultSummary(vault) });
    }
    return sendJson(res, 400, { error: 'Ação GET inválida.' });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = String(body.action || action || '');

  // Authenticated 24/7 external cron endpoint (GitHub Actions / Vercel Cron) — no browser session required
  if (postAction === 'cron_learn') {
    const expected = String(process.env.SERVION_CRON_SECRET || '').trim();
    const authHeader = String(req.headers.authorization || '').trim();
    const provided = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    if (!expected || !provided) {
      return sendJson(res, 401, { error: 'SERVION_CRON_SECRET não configurado ou ausente.' });
    }
    const a = Buffer.from(expected);
    const b = Buffer.from(provided);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return sendJson(res, 403, { error: 'Token cron inválido.' });
    }
    const vaultState = NeroVault.readVault();
    if (!vaultState.enabled && !body.force) {
      return sendJson(res, 200, { ok: true, skipped: true, reason: 'Modo Start está pausado no Servion.', vaultSummary: NeroVault.getVaultSummary(vaultState) });
    }
    const cycle = await NeroVault.runLearningCycle(body.topic || '');
    return sendJson(res, 200, cycle);
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária.' });
  }
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
  if (!isCreator) {
    return sendJson(res, 403, { error: 'NERVIY SERVION é exclusivo do Criador.' });
  }
  const store = ServionCore.readStore();

  // ---- Independent NERO Verified Web Learner (Start / Pausar / Manual Step) ----
  if (postAction === 'nero_learn_toggle') {
    if (!isCreator) return sendJson(res, 403, { error: 'Somente o Criador pode ligar ou pausar o aprendizado contínuo do NERO.' });
    const currentVault = NeroVault.readVault();
    const nextEnabled = typeof body.enabled === 'boolean' ? body.enabled : !currentVault.enabled;
    const saved = NeroVault.writeVaultSafe({ ...currentVault, enabled: nextEnabled });
    return sendJson(res, 200, { ok: true, vaultSummary: NeroVault.getVaultSummary(saved.vault) });
  }

  if (postAction === 'nero_learn_step') {
    if (!isCreator) return sendJson(res, 403, { error: 'Somente o Criador pode disparar estudo manual do NERO.' });
    const customTopic = ServionCore.scrubText(String(body.topic || ''), 90);
    const cycle = await NeroVault.runLearningCycle(customTopic);
    return sendJson(res, 200, cycle);
  }

  if (postAction === 'nero_vault_merge') {
    if (!isCreator) return sendJson(res, 403, { error: 'Somente o Criador pode mesclar a memória do NERO.' });
    const currentVault = NeroVault.readVault();
    const rawFacts = Array.isArray(body.facts) ? body.facts.slice(0, 500) : [];
    const validatedFacts = [];
    for (const item of rawFacts) {
      const check = NeroVault.validateKnowledgeCandidate(item);
      if (check.ok) {
        validatedFacts.push({
          ...check.record,
          id: String(item.id || check.record.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || check.record.id,
          contentTier: item.contentTier === 'adulto_18' || check.record.contentTier === 'adulto_18' ? 'adulto_18' : 'geral',
          updatedAt: Number(item.clientUpdatedMs || item.updatedAt || check.record.updatedAt),
        });
      }
    }
    const cloudState = body.state && typeof body.state === 'object' ? body.state : null;
    const cloudTs = Number(cloudState?.clientUpdatedMs || 0);
    const localEmpty = currentVault.records.length === 0;
    const shouldAdoptState = Boolean(cloudState && (localEmpty || cloudTs > Number(currentVault.updatedAt || 0)));
    const existingQueue = Array.isArray(currentVault.discoveredQueue) ? currentVault.discoveredQueue : [];
    const incomingQueue = Array.isArray(body.discoveredQueue || cloudState?.discoveredQueue)
      ? (body.discoveredQueue || cloudState?.discoveredQueue).filter((q) => typeof q === 'string').slice(0, 500)
      : [];
    const mergedQueue = Array.from(new Set([...existingQueue, ...incomingQueue])).slice(0, 500);
    const nextPatch = {
      ...currentVault,
      records: validatedFacts,
      discoveredQueue: mergedQueue,
      enabled: shouldAdoptState && typeof cloudState.enabled === 'boolean' ? cloudState.enabled : currentVault.enabled,
      topicCursor: shouldAdoptState && Number.isFinite(Number(cloudState.topicCursor))
        ? Math.max(currentVault.topicCursor, Math.floor(Number(cloudState.topicCursor)))
        : currentVault.topicCursor,
      totalDiscardedCount: Math.max(
        Number(currentVault.totalDiscardedCount || 0),
        Number(cloudState?.totalDiscardedCount || 0),
      ),
      lastRunAt: Math.max(Number(currentVault.lastRunAt || 0), Number(cloudState?.lastRunAt || 0)),
      lastTopic: shouldAdoptState && cloudState.lastTopic ? String(cloudState.lastTopic).slice(0, 120) : currentVault.lastTopic,
    };
    const saved = NeroVault.writeVaultSafe(nextPatch);
    return sendJson(res, 200, {
      ok: true,
      addedCount: saved.addedCount,
      updatedCount: saved.updatedCount,
      vaultSummary: NeroVault.getVaultSummary(saved.vault),
    });
  }

  // ---- Creator-only Bug Agent controls ----
  if (postAction === 'bug_rename' || postAction === 'bug_toggle_pause') {
    if (!isCreator) return sendJson(res, 403, { error: 'Somente o Criador pode configurar o Agente de Bugs.' });
    if (postAction === 'bug_rename') {
      const nextName = ServionCore.scrubText(String(body.agentName || ''), 48);
      if (!nextName) return sendJson(res, 400, { error: 'Informe um nome válido para o agente.' });
      store.bugAgent.agentName = nextName;
    } else {
      store.bugAgent.paused = Boolean(body.paused);
      store.profile.paused = Boolean(body.paused);
    }
    ServionCore.writeStore(store);
    return sendJson(res, 200, ServionCore.getPublicOverview(store, { isCreator }));
  }

  if (postAction === 'bug_report' || postAction === 'bug_sweep') {
    if (!isCreator) return sendJson(res, 403, { error: 'Somente o Criador pode registrar ou executar varreduras do Agente de Bugs.' });
    const items = Array.isArray(body.reports) ? body.reports : (body.report ? [body.report] : []);
    const saved = [];
    for (const item of items.slice(0, 90)) {
      const rep = ServionCore.upsertBugReport(store, item);
      if (rep) saved.push(rep);
    }
    if (postAction === 'bug_sweep') {
      store.bugAgent.lastSweepAt = Date.now();
      store.bugAgent.totalSweeps = (store.bugAgent.totalSweeps || 0) + 1;
    }
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, saved, bugAgent: store.bugAgent });
  }

  if (postAction === 'bug_resolve') {
    if (!isCreator) return sendJson(res, 403, { error: 'Somente o Criador pode atualizar status de bugs.' });
    const target = store.bugAgent.reports.find((r) => r.id === body.id);
    if (!target) return sendJson(res, 404, { error: 'Relatório de bug não encontrado.' });
    if (body.status === 'open') {
      target.status = 'open';
      target.resolvedAt = 0;
    } else if (body.verifiedProbePassed === true) {
      target.status = 'verified_resolved';
      target.resolvedAt = Date.now();
    } else {
      target.status = 'awaiting_retest';
      target.resolvedAt = 0;
    }
    ServionCore.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      report: target,
      honestyNote: target.status === 'awaiting_retest'
        ? 'Marcado como aguardando reteste — somente um teste real aprovado marca como verified_resolved.'
        : '',
    });
  }

  // ---- Creator-only Real Bug Diagnosis & Approval-Gated Source Patching ----
  if (postAction === 'bug_diagnose_patch') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    const bugObj = (body.bug && typeof body.bug === 'object')
      ? body.bug
      : store.bugAgent.reports.find((r) => r.id === body.bugId) || { id: String(body.bugId || ''), title: String(body.title || ''), area: String(body.area || ''), detail: String(body.detail || '') };
    const diag = ServionPatch.diagnoseBugAndBuildPatch(bugObj, {
      targetFile: body.targetFile,
      targetContent: body.targetContent,
      replacementContent: body.replacementContent,
      summary: body.summary,
    });
    if (!diag.ok) return sendJson(res, 400, diag);
    if (!Array.isArray(store.patchProposals)) store.patchProposals = [];
    store.patchProposals.unshift(diag.patch);
    store.patchProposals = store.patchProposals.slice(0, 40);
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, patch: diag.patch });
  }

  if (postAction === 'bug_apply_patch') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    if (body.approved !== true) {
      return sendJson(res, 400, { ok: false, error: 'Confirme explicitamente a aprovação antes de aplicar a correção.' });
    }
    if (!Array.isArray(store.patchProposals)) store.patchProposals = [];
    const patch = store.patchProposals.find((p) => p.id === body.patchId);
    if (!patch) return sendJson(res, 404, { ok: false, error: 'Proposta de correção não encontrada.' });
    const out = ServionPatch.applyApprovedPatch(patch, { approved: true });
    if (!out.ok) {
      patch.status = out.rolledBack ? 'rolled_back' : patch.status;
      patch.lastError = out.error;
      ServionCore.writeStore(store);
      return sendJson(res, 400, out);
    }
    patch.status = 'applied';
    patch.backupId = out.backupId;
    patch.appliedAt = out.appliedAt;
    if (patch.bugId) {
      const targetBug = store.bugAgent.reports.find((r) => r.id === patch.bugId);
      if (targetBug) {
        targetBug.status = 'verified_resolved';
        targetBug.resolvedAt = Date.now();
        targetBug.resolvedByPatchId = patch.id;
      }
    }
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, patch, ...out, bugAgent: store.bugAgent });
  }

  if (postAction === 'bug_discard_patch') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    if (!Array.isArray(store.patchProposals)) store.patchProposals = [];
    const patch = store.patchProposals.find((p) => p.id === body.patchId);
    if (!patch) return sendJson(res, 404, { ok: false, error: 'Proposta não encontrada.' });
    patch.status = 'discarded';
    patch.discardedAt = Date.now();
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, patch });
  }

  if (postAction === 'bug_revert_patch') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    if (!Array.isArray(store.patchProposals)) store.patchProposals = [];
    const patch = store.patchProposals.find((p) => p.id === body.patchId);
    if (!patch) return sendJson(res, 404, { ok: false, error: 'Proposta não encontrada.' });
    const rev = ServionPatch.revertPatchBackup(patch);
    if (!rev.ok) return sendJson(res, 400, rev);
    patch.status = 'reverted';
    patch.revertedAt = rev.revertedAt;
    if (patch.bugId) {
      const targetBug = store.bugAgent.reports.find((r) => r.id === patch.bugId);
      if (targetBug && targetBug.resolvedByPatchId === patch.id) {
        targetBug.status = 'open';
        targetBug.resolvedAt = 0;
      }
    }
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, patch, ...rev, bugAgent: store.bugAgent });
  }

  // ---- Block passive chat XP inflation & support verified intelligence reset ----
  if (postAction === 'distill_success') {
    return sendJson(res, 403, {
      ok: false,
      applied: false,
      blocked: true,
      error: 'Ganho de inteligência via chat comum está bloqueado. Use vídeos/imagens verificados ou correções reais no NEXUS SERVION.',
      profile: store.profile,
      neuralModel: store.neuralModel,
    });
  }

  if (postAction === 'reset_unverified') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    const audit = ServionCore.auditAndResetUnverifiedIntelligence(store, { force: true });
    ServionCore.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      resetPerformed: audit.resetPerformed,
      previousPoints: audit.previousPoints,
      profile: store.profile,
      neuralModel: store.neuralModel,
      lessons: store.lessons,
    });
  }

  if (postAction === 'train_nerviy') {
    if (!isCreator) return sendJson(res, 403, { error: 'Treinamento direto exclusivo do Criador.' });
    const out = NerviyNative.trainFromFeedback(store, body);
    ServionCore.writeStore(store);
    return sendJson(res, 200, out);
  }

  // ---- Native Multimodal Video/Image Chunk Analysis (Zero Gemini) ----
  if (postAction === 'analyze_video_chunk') {
    if (!isCreator) return sendJson(res, 403, { error: 'O treinamento de vídeos no NEXUS SERVION é exclusivo do Criador.' });
    const imageBlocks = extractImageBlocks(body.frames);
    if (imageBlocks.length === 0) {
      return sendJson(res, 400, { error: 'Envie ao menos 1 quadro válido do vídeo/imagem para análise visual.' });
    }
    const startSec = Math.max(0, Number(body.startSec) || 0);
    const endSec = Math.max(startSec, Number(body.endSec) || startSec);
    const chunkIndex = Math.max(0, Math.floor(Number(body.chunkIndex) || 0));
    const totalChunks = Math.max(1, Math.floor(Number(body.totalChunks) || 1));
    const attempt = Math.max(1, Math.floor(Number(body.attempt) || 1));

    const analysis = NerviyNative.analyzeMediaChunkNative(store, {
      frames: imageBlocks,
      startSec,
      endSec,
      attempt,
      note: body.note,
      title: body.title,
      clientClarityScore: body.clientClarityScore,
    });
    ServionCore.writeStore(store);

    return sendJson(res, 200, {
      ok: true,
      chunkIndex,
      totalChunks,
      startSec,
      endSec,
      attempt,
      metrics: analysis.metrics,
      neuralModel: store.neuralModel,
      analysis: {
        observedSummary: analysis.observedSummary,
        thoughtLine: analysis.thoughtLine,
        keyConcepts: analysis.keyConcepts,
        understood: analysis.understood,
        needsRewind: analysis.needsRewind,
        rewindReason: analysis.rewindReason,
        clarityScore: analysis.clarityScore,
      },
    });
  }

  // ---- Native Final Video / Image Synthesis (Zero Gemini) ----
  if (postAction === 'finalize_tutorial') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    const chunkNotes = Array.isArray(body.chunkNotes) ? body.chunkNotes.slice(0, 60) : [];
    if (chunkNotes.length === 0) {
      return sendJson(res, 400, { error: 'Nenhum bloco observado foi enviado para síntese final.' });
    }
    const synth = NerviyNative.finalizeMediaTrainingNative(store, body);
    const session = {
      id: `vs_${crypto.randomBytes(5).toString('hex')}`,
      title: ServionCore.scrubText(String(body.title || 'Tutorial'), 120),
      source: body.source === 'tutorial_image' ? 'tutorial_image' : 'tutorial_video',
      durationSec: Math.max(0, Number(body.durationSec) || 0),
      rewindCount: Math.max(0, Math.floor(Number(body.rewindCount) || 0)),
      chunksCount: chunkNotes.length,
      learned: synth.learned,
      verdict: synth.verdict,
      extraTip: synth.extraTip,
      pointsAdded: synth.applied.pointsAdded || 0,
      metrics: synth.metrics,
      createdAt: Date.now(),
    };
    store.videoSessions.unshift(session);
    if (store.videoSessions.length > 40) store.videoSessions = store.videoSessions.slice(0, 40);
    ServionCore.writeStore(store);

    return sendJson(res, 200, {
      ok: true,
      session,
      lesson: synth.applied.lesson || null,
      pointsAdded: synth.applied.pointsAdded || 0,
      profile: store.profile,
      neuralModel: store.neuralModel,
      metrics: synth.metrics,
    });
  }

  // ---- Creator-only 100% Native NERVIY Chat & Self-Build Planner ----
  if (postAction === 'plan_chat') {
    if (!isCreator) return sendJson(res, 403, { error: 'O chat de auto-construção do NEXUS SERVION é exclusivo do Criador.' });
    const prompt = ServionCore.scrubText(String(body.prompt || ''), 2400);
    if (!prompt) return sendJson(res, 400, { error: 'Digite uma mensagem ou pedido para o NERVIY.' });

    const nativeOut = NerviyNative.respondToServionMessage(store, prompt, {
      clientErrors: Array.isArray(body.clientErrors) ? body.clientErrors : [],
      clientOpenReports: Array.isArray(body.clientOpenReports) ? body.clientOpenReports : [],
      notifiedBugIds: Array.isArray(body.notifiedBugIds) ? body.notifiedBugIds : [],
      history: Array.isArray(body.history) ? body.history.slice(-12) : [],
      neroVault: NeroVault.getVaultSummary(),
    });

    if (nativeOut.mode === 'blender_preview') {
      return sendJson(res, 200, {
        ok: true,
        mode: 'blender_preview',
        reply: nativeOut.reply,
        blenderBlueprint: nativeOut.blenderBlueprint,
        thoughtSteps: [],
        plan: null,
        profile: store.profile,
        neuralModel: store.neuralModel,
        bugAgent: store.bugAgent,
        metrics: nativeOut.metrics,
      });
    }

    if (nativeOut.mode === 'chat') {
      ServionCore.writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        mode: 'chat',
        reply: nativeOut.reply,
        alertNotice: nativeOut.alertNotice || '',
        newlyNotifiedBugIds: nativeOut.newlyNotifiedBugIds || [],
        thoughtSteps: [],
        plan: null,
        profile: store.profile,
        neuralModel: store.neuralModel,
        bugAgent: store.bugAgent,
        metrics: nativeOut.metrics,
      });
    }

    const plan = {
      id: `plan_${crypto.randomBytes(5).toString('hex')}`,
      prompt,
      domain: nativeOut.domain,
      targetDomains: nativeOut.targetDomains,
      targetBugIds: nativeOut.targetBugIds,
      planTitle: ServionCore.scrubText(nativeOut.planTitle, 140),
      reply: ServionCore.scrubText(nativeOut.reply, 2000),
      thoughtSteps: nativeOut.thoughtSteps.slice(0, 8),
      planSteps: nativeOut.planSteps.slice(0, 10),
      suggestions: nativeOut.suggestions.slice(0, 6),
      suggestedBranch: nativeOut.suggestedBranch,
      askCreatorQuestion: nativeOut.askCreatorQuestion,
      githubSafe: true,
      status: 'awaiting_feedback',
      metrics: nativeOut.metrics,
      createdAt: Date.now(),
    };
    store.plans.unshift(plan);
    if (store.plans.length > 60) store.plans = store.plans.slice(0, 60);
    ServionCore.writeStore(store);

    return sendJson(res, 200, {
      ok: true,
      mode: 'plan',
      plan,
      profile: store.profile,
      neuralModel: store.neuralModel,
      bugAgent: store.bugAgent,
      metrics: nativeOut.metrics,
    });
  }

  // ---- Plan Approval -> Immediate Live Execution, Bug Resolution & NERVIY Training ----
  if (postAction === 'plan_decision' || postAction === 'plan_execute') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    const plan = store.plans.find((p) => p.id === body.planId) || (body.planSnapshot && typeof body.planSnapshot === 'object' ? {
      id: String(body.planId || `plan_${crypto.randomBytes(4).toString('hex')}`),
      prompt: ServionCore.scrubText(String(body.planSnapshot.prompt || 'Execução direta NERVIY'), 1200),
      planTitle: ServionCore.scrubText(String(body.planSnapshot.planTitle || 'Plano NERVIY'), 140),
      planSteps: (Array.isArray(body.planSnapshot.planSteps) ? body.planSnapshot.planSteps : (Array.isArray(body.planSnapshot.steps) ? body.planSnapshot.steps : [])).slice(0, 10).map((s) => ServionCore.scrubText(String(s), 240)),
      targetBugIds: Array.isArray(body.planSnapshot.targetBugIds) ? body.planSnapshot.targetBugIds : [],
      targetDomains: Array.isArray(body.planSnapshot.targetDomains) ? body.planSnapshot.targetDomains : ['general'],
      suggestedBranch: String(body.planSnapshot.suggestedBranch || 'feat/nerviy-update').replace(/[^a-zA-Z0-9/_\-]/g, '').slice(0, 64),
    } : null);

    if (!plan) return sendJson(res, 404, { error: 'Plano não encontrado.' });

    const decision = postAction === 'plan_execute'
      ? 'approved'
      : (body.decision === 'approved' ? 'approved' : (body.decision === 'rejected' ? 'rejected' : 'awaiting_feedback'));

    plan.creatorNote = ServionCore.scrubText(String(body.note || ''), 500);
    plan.updatedAt = Date.now();

    if (decision === 'approved') {
      if (!store.plans.some((p) => p.id === plan.id)) {
        store.plans.unshift(plan);
      }
      const execOut = NerviyNative.trainAndExecutePlan(store, plan, {
        clientErrors: Array.isArray(body.clientErrors) ? body.clientErrors : [],
        clientOpenReports: Array.isArray(body.clientOpenReports) ? body.clientOpenReports : [],
        domFixesApplied: Math.max(0, Number(body.domFixesApplied) || 0),
      });
      ServionCore.writeStore(store);
      return sendJson(res, 200, {
        ...execOut,
        bugAgent: store.bugAgent,
      });
    }

    plan.status = decision;
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, plan });
  }

  return sendJson(res, 400, { error: 'Ação POST desconhecida.' });
}

module.exports = (req, res) => DurableApi.runDurableHandler(req, res, ['accounts', 'servion'], handler);
