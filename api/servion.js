/**
 * NERVIY-NERO — /api/servion
 * Backend API for NEXUS SERVION:
 *  - Zeroed Intelligence overview & verified learning persistence
 *  - Multimodal tutorial image & chunked long-video analysis with rewind checks (@google/genai Interactions API)
 *  - Creator-only self-build planner (multi-IA safe plan & suggestions; GitHub niyy7 rules enforced)
 *  - Human QA Bug Agent persistence (voice sync latency, voice swap, DOM/UI, regressions)
 *  - Anonymized verified AI success distillation into NERVIY knowledge
 */
const { GoogleGenAI } = require('@google/genai');
const crypto = require('node:crypto');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const ServionCore = require('../lib/nerviyServionCore');
const { getCurrentUser, checkSameOrigin } = require('./auth');

const GEMINI_MODEL = 'gemini-helium';

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { error: 'JSON inválido.' };
    }
  }
  return { data: body || {} };
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.length < 10) {
    throw new Error('GEMINI_API_KEY não configurada no servidor (Settings > Secrets).');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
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
    if (b64.length > 6_000_000) continue; // keep request compact
    blocks.push({ type: 'image', mime_type: mime, data: b64 });
  }
  return blocks;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

module.exports = async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/servion', 'http://localhost');
  const action = String(url.searchParams.get('action') || 'overview');
  const currentUser = getCurrentUser(req);

  if (req.method === 'GET') {
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para acessar o NEXUS SERVION.' });
    }
    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    const store = ServionCore.readStore();
    if (action === 'overview') {
      return sendJson(res, 200, ServionCore.getPublicOverview(store, { isCreator }));
    }
    if (action === 'export') {
      if (!isCreator) return sendJson(res, 403, { error: 'Apenas o Criador pode exportar o estado completo.' });
      return sendJson(res, 200, { ok: true, app: 'NERVIY-NERO', exportedAt: new Date().toISOString(), store });
    }
    return sendJson(res, 400, { error: 'Ação GET inválida.' });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária.' });
  }
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = String(body.action || action || '');
  const store = ServionCore.readStore();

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
    for (const item of items.slice(0, 25)) {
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
    target.status = body.status === 'open' ? 'open' : 'resolved';
    target.resolvedAt = target.status === 'resolved' ? Date.now() : 0;
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, report: target });
  }

  // ---- Anonymized AI success distillation (safe for any authenticated user's verified task) ----
  if (postAction === 'distill_success') {
    const title = ServionCore.scrubText(String(body.title || ''), 120);
    const taskSummary = ServionCore.scrubText(String(body.summary || ''), 1500);
    if (!title || taskSummary.length < 24) {
      return sendJson(res, 400, { error: 'Resumo insuficiente para gerar lição verificada.' });
    }
    const result = ServionCore.applyVerifiedLesson(store, {
      source: 'distilled_ai_success',
      sourceModel: body.sourceModel || 'vault-ai',
      title,
      summary: taskSummary,
      extraTip: body.extraTip || '',
      skillGains: body.skillGains || { codigo: 0.4, planejamento: 0.3, ideias: 0.3 },
      verified: true,
      learned: true,
    });
    if (result.applied) ServionCore.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      ...result,
      profile: store.profile,
    });
  }

  // ---- Multimodal Video Chunk Analysis (with real rewind decision) ----
  if (postAction === 'analyze_video_chunk') {
    if (!isCreator) return sendJson(res, 403, { error: 'O treinamento de vídeos no NEXUS SERVION é exclusivo do Criador.' });
    const imageBlocks = extractImageBlocks(body.frames);
    if (imageBlocks.length === 0) {
      return sendJson(res, 400, { error: 'Envie ao menos 1 quadro válido do vídeo/imagem para análise visual.' });
    }
    const startSec = Math.max(0, Number(body.startSec) || 0);
    const endSec = Math.max(startSec, Number(body.endSec) || startSec);
    const durationSec = Math.max(endSec, Number(body.durationSec) || endSec);
    const chunkIndex = Math.max(0, Math.floor(Number(body.chunkIndex) || 0));
    const totalChunks = Math.max(1, Math.floor(Number(body.totalChunks) || 1));
    const attempt = Math.max(1, Math.floor(Number(body.attempt) || 1));
    const userNote = ServionCore.scrubText(String(body.note || ''), 500);
    const mediaTitle = ServionCore.scrubText(String(body.title || 'Tutorial em vídeo'), 120);

    try {
      const ai = getGeminiClient();
      const promptText =
        `Analise cuidadosamente os quadros visuais enviados do tutorial "${mediaTitle}" ` +
        `referentes APENAS ao trecho ${formatTime(startSec)} até ${formatTime(endSec)} (duração total: ${formatTime(durationSec)}, bloco ${chunkIndex + 1}/${totalChunks}, tentativa ${attempt}).\n` +
        (userNote ? `Observação do Criador: ${userNote}\n` : '') +
        `Responda em português brasileiro com honestidade técnica:\n` +
        `- Descreva apenas o que está REALMENTE visível nos quadros.\n` +
        `- Avalie se esse trecho ficou claro (understood: true) ou se há código/tela cortada, borrada ou rápida demais que precisa ser revista (understood: false, needsRewind: true).\n` +
        `- Se attempt >= 2, seja objetivo com o que conseguiu confirmar.\n` +
        `- Liste conceitos técnicos reais aprendidos neste trecho e, em thoughtLine, uma frase curta estilo log de pensamento (ex.: "Observando menu de ParticleEmitter e valores de transparência").`;

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: 'Você é o módulo de visão e aprendizado real do NERVIY (NERVIY-NERO). Nunca finja ter entendido algo que não aparece nos quadros. Retorne exclusivamente o JSON solicitado.',
        input: [...imageBlocks, { type: 'text', text: promptText }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              observedSummary: { type: 'string' },
              thoughtLine: { type: 'string' },
              keyConcepts: { type: 'array', items: { type: 'string' } },
              understood: { type: 'boolean' },
              needsRewind: { type: 'boolean' },
              rewindReason: { type: 'string' },
              clarityScore: { type: 'number' },
            },
            required: ['observedSummary', 'thoughtLine', 'keyConcepts', 'understood', 'needsRewind', 'clarityScore'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const raw = (interaction.output_text || '{}').trim();
      const analysis = JSON.parse(raw);
      return sendJson(res, 200, {
        ok: true,
        chunkIndex,
        totalChunks,
        startSec,
        endSec,
        attempt,
        analysis: {
          observedSummary: ServionCore.scrubText(String(analysis.observedSummary || ''), 800),
          thoughtLine: ServionCore.scrubText(String(analysis.thoughtLine || ''), 240),
          keyConcepts: Array.isArray(analysis.keyConcepts)
            ? analysis.keyConcepts.slice(0, 6).map((c) => ServionCore.scrubText(String(c), 90)).filter(Boolean)
            : [],
          understood: Boolean(analysis.understood),
          needsRewind: Boolean(analysis.needsRewind && attempt < 2),
          rewindReason: ServionCore.scrubText(String(analysis.rewindReason || ''), 240),
          clarityScore: Math.max(0, Math.min(100, Math.round(Number(analysis.clarityScore) || 0))),
        },
      });
    } catch (err) {
      return sendJson(res, 502, {
        error: `Falha ao analisar o trecho ${formatTime(startSec)}–${formatTime(endSec)}: ${err?.message || 'verifique GEMINI_API_KEY em Settings > Secrets.'}`,
      });
    }
  }

  // ---- Final Video / Image Synthesis (honest verdict + extra tip beyond the video + real Intelligence gain) ----
  if (postAction === 'finalize_tutorial') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    const title = ServionCore.scrubText(String(body.title || 'Tutorial'), 120);
    const source = body.source === 'tutorial_image' ? 'tutorial_image' : 'tutorial_video';
    const durationSec = Math.max(0, Number(body.durationSec) || 0);
    const rewindCount = Math.max(0, Math.floor(Number(body.rewindCount) || 0));
    const chunkNotes = Array.isArray(body.chunkNotes) ? body.chunkNotes.slice(0, 60) : [];
    const userNote = ServionCore.scrubText(String(body.note || ''), 500);

    if (chunkNotes.length === 0) {
      return sendJson(res, 400, { error: 'Nenhum bloco observado foi enviado para síntese final.' });
    }

    const digest = chunkNotes
      .map((n, i) => `Bloco ${i + 1} (${formatTime(n.startSec)}–${formatTime(n.endSec)}, clareza ${n.clarityScore ?? 0}%): ${ServionCore.scrubText(String(n.observedSummary || ''), 320)}`)
      .join('\n');

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'Você é o NERVIY consolidando um tutorial recém-assistido. Só marque learned=true se realmente houve conteúdo técnico/prático verificável nos blocos observados. Além do resumo, sempre ofereça em extraTip uma técnica prática útil que o vídeo NÃO mostrou explicitamente.',
        input:
          `Tutorial: "${title}" (${source === 'tutorial_video' ? `vídeo de ${formatTime(durationSec)}, ${rewindCount} revisão(ões)` : 'imagem(ns)'})\n` +
          (userNote ? `Foco pedido pelo Criador: ${userNote}\n` : '') +
          `Notas cronológicas dos blocos observados:\n${digest}\n\n` +
          `Produza o veredito final honesto e os ganhos reais (valores pequenos e proporcionais: 0.2 a 4.0 por habilidade).`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              learned: { type: 'boolean' },
              verdict: { type: 'string' },
              summary: { type: 'string' },
              extraTip: { type: 'string' },
              skillGains: {
                type: 'object',
                properties: {
                  falar: { type: 'number' },
                  homework: { type: 'number' },
                  codigo: { type: 'number' },
                  leitura: { type: 'number' },
                  planejamento: { type: 'number' },
                  ideias: { type: 'number' },
                },
                required: ['falar', 'homework', 'codigo', 'leitura', 'planejamento', 'ideias'],
              },
            },
            required: ['learned', 'verdict', 'summary', 'extraTip', 'skillGains'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const synth = JSON.parse((interaction.output_text || '{}').trim());
      const applied = ServionCore.applyVerifiedLesson(store, {
        source,
        sourceModel: GEMINI_MODEL,
        title,
        summary: synth.summary,
        extraTip: synth.extraTip,
        skillGains: synth.learned ? synth.skillGains : {},
        verified: Boolean(synth.learned),
        learned: Boolean(synth.learned),
        durationSec,
        rewindCount,
      });

      const session = {
        id: `vs_${crypto.randomBytes(5).toString('hex')}`,
        title,
        source,
        durationSec,
        rewindCount,
        chunksCount: chunkNotes.length,
        learned: Boolean(synth.learned),
        verdict: ServionCore.scrubText(String(synth.verdict || ''), 500),
        extraTip: ServionCore.scrubText(String(synth.extraTip || ''), 1000),
        pointsAdded: applied.pointsAdded || 0,
        createdAt: Date.now(),
      };
      store.videoSessions.unshift(session);
      if (store.videoSessions.length > 40) store.videoSessions = store.videoSessions.slice(0, 40);
      ServionCore.writeStore(store);

      return sendJson(res, 200, {
        ok: true,
        session,
        lesson: applied.lesson || null,
        pointsAdded: applied.pointsAdded || 0,
        profile: store.profile,
      });
    } catch (err) {
      return sendJson(res, 502, {
        error: `Falha ao consolidar aprendizado do tutorial: ${err?.message || 'erro na API Gemini.'}`,
      });
    }
  }

  // ---- Creator-only NEXUS SERVION Self-Build Chat & Plan ----
  if (postAction === 'plan_chat') {
    if (!isCreator) return sendJson(res, 403, { error: 'O chat de auto-construção do NEXUS SERVION é exclusivo do Criador.' });
    const prompt = ServionCore.scrubText(String(body.prompt || ''), 2400);
    if (!prompt) return sendJson(res, 400, { error: 'Digite um pedido ou ideia para o NERVIY analisar.' });

    const recentLessonsText = store.lessons.slice(0, 6)
      .map((l) => `- ${l.title}: ${l.summary.slice(0, 140)}`)
      .join('\n') || '- Nenhuma lição verificada ainda (NERVIY está começando do zero).';

    const openBugsText = store.bugAgent.reports.filter((b) => b.status !== 'resolved').slice(0, 5)
      .map((b) => `- [${b.category}] ${b.title} (${b.area})`)
      .join('\n') || '- Nenhum bug aberto.';

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          `${ServionCore.CREATOR_GITHUB_GUARD_NOTE.body}\n` +
          `Regras GitHub obrigatórias:\n${ServionCore.CREATOR_GITHUB_GUARD_NOTE.rules.map((r) => `- ${r}`).join('\n')}\n\n` +
          `Você é o NERVIY operando no workspace NEXUS SERVION do Criador (fellipealvesdossantosreidelas@gmail.com).\n` +
          `Analise o pedido, monte um plano claro e reversível (branch separada em niyy7/NERVIY-NERO, sem force-push, sem binários no Git), dê sugestões práticas e peça a opinião do Criador antes de executar qualquer mudança.\n` +
          `Lições verificadas que o NERVIY já aprendeu:\n${recentLessonsText}\n` +
          `Bugs abertos pelo ${store.bugAgent.agentName}:\n${openBugsText}`,
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              thoughtSteps: { type: 'array', items: { type: 'string' } },
              reply: { type: 'string' },
              planTitle: { type: 'string' },
              planSteps: { type: 'array', items: { type: 'string' } },
              suggestions: { type: 'array', items: { type: 'string' } },
              suggestedBranch: { type: 'string' },
              askCreatorQuestion: { type: 'string' },
              githubSafe: { type: 'boolean' },
            },
            required: ['thoughtSteps', 'reply', 'planTitle', 'planSteps', 'suggestions', 'suggestedBranch', 'askCreatorQuestion', 'githubSafe'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const data = JSON.parse((interaction.output_text || '{}').trim());
      const plan = {
        id: `plan_${crypto.randomBytes(5).toString('hex')}`,
        prompt,
        planTitle: ServionCore.scrubText(String(data.planTitle || 'Plano NERVIY'), 140),
        reply: ServionCore.scrubText(String(data.reply || ''), 2000),
        thoughtSteps: Array.isArray(data.thoughtSteps) ? data.thoughtSteps.slice(0, 8).map((s) => ServionCore.scrubText(String(s), 240)) : [],
        planSteps: Array.isArray(data.planSteps) ? data.planSteps.slice(0, 10).map((s) => ServionCore.scrubText(String(s), 240)) : [],
        suggestions: Array.isArray(data.suggestions) ? data.suggestions.slice(0, 6).map((s) => ServionCore.scrubText(String(s), 240)) : [],
        suggestedBranch: String(data.suggestedBranch || 'feat/nerviy-update').replace(/[^a-zA-Z0-9/_\-]/g, '').slice(0, 64) || 'feat/nerviy-update',
        askCreatorQuestion: ServionCore.scrubText(String(data.askCreatorQuestion || 'O que você acha deste plano? Deseja aprovar ou ajustar alguma etapa?'), 320),
        githubSafe: Boolean(data.githubSafe !== false),
        status: 'awaiting_feedback',
        createdAt: Date.now(),
      };
      store.plans.unshift(plan);
      if (store.plans.length > 60) store.plans = store.plans.slice(0, 60);
      ServionCore.writeStore(store);

      return sendJson(res, 200, { ok: true, plan, profile: store.profile });
    } catch (err) {
      return sendJson(res, 502, {
        error: `Falha ao gerar plano no NEXUS SERVION: ${err?.message || 'verifique GEMINI_API_KEY em Settings > Secrets.'}`,
      });
    }
  }

  if (postAction === 'plan_decision') {
    if (!isCreator) return sendJson(res, 403, { error: 'Exclusivo do Criador.' });
    const plan = store.plans.find((p) => p.id === body.planId);
    if (!plan) return sendJson(res, 404, { error: 'Plano não encontrado.' });
    const decision = body.decision === 'approved' ? 'approved' : (body.decision === 'rejected' ? 'rejected' : 'awaiting_feedback');
    plan.status = decision;
    plan.creatorNote = ServionCore.scrubText(String(body.note || ''), 500);
    plan.updatedAt = Date.now();
    ServionCore.writeStore(store);
    return sendJson(res, 200, { ok: true, plan });
  }

  return sendJson(res, 400, { error: 'Ação POST desconhecida.' });
};
