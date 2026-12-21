/**
 * NERVIY-NERO — NEXUS SERVION Core Domain Logic
 * Manages NERVIY's zeroed-by-default Intelligence profile, verified multimodal
 * learning (including chunked long-video study with automatic rewind), anonymized
 * AI success distillation, self-build plans, and the human QA Bug Agent.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const SERVION_FILE = path.join(DATA_DIR, 'nerviy-servion-store.json');

const CREATOR_GITHUB_GUARD_NOTE = {
  id: 'github-rules-guard-niyy7',
  title: 'AVISO EXTREMO — REGRAS DO GITHUB (niyy7 / NERVIY-NERO)',
  audience: 'Apenas IAs conectadas à conta fellipealvesdossantosreidelas@gmail.com (Claude Code, ChatGPT, Gemini, ARVION, NERVIY)',
  severity: 'critical',
  body: 'Uma conta anterior do GitHub foi banida por automações que violaram as regras. NENHUMA IA (Claude Code, ChatGPT, Gemini ou o próprio NERVIY) está autorizada a violar as diretrizes na nova conta niyy7 ou no repositório privado niyy7/NERVIY-NERO.',
  rules: [
    'PROIBIDO apagar .git, reescrever histórico ou executar git push --force / --force-with-lease em main.',
    'PROIBIDO identidade falsa de bot (ex.: bot@...) ou loops automáticos de commit/push.',
    'PROIBIDO enviar APKs (.apk), keystores (.jks), .env, .data/ ou gravações pesadas (.mp4) para o Git.',
    'PROIBIDO colocar tokens (ghp_, github_pat_, sk-, AIza) em URLs, argumentos CLI, logs ou commits.',
    'SEMPRE planeje primeiro, peça aprovação explícita do Criador e proponha mudanças em branch separada (feat/... ou fix/...).',
  ],
};

const SKILL_KEYS = ['falar', 'homework', 'codigo', 'leitura', 'planejamento', 'ideias'];

const SKILL_META = {
  falar: { label: 'FALAR', color: '#38bdf8', icon: 'chat', maxDisplay: 100 },
  homework: { label: 'Trabalhos de casa', color: '#a78bfa', icon: 'edit', maxDisplay: 100 },
  codigo: { label: 'CÓDIGO', color: '#34d399', icon: 'code', maxDisplay: 100 },
  leitura: { label: 'LEITURA', color: '#fb923c', icon: 'book', maxDisplay: 100 },
  planejamento: { label: 'PLANEJAMENTO', color: '#facc15', icon: 'list', maxDisplay: 100 },
  ideias: { label: 'IDEIAS', color: '#f472b6', icon: 'bulb', maxDisplay: 100 },
};

const MILESTONES = [
  { level: 0, target: 100, name: 'Aprendiz Inicial', initials: 'AP' },
  { level: 1, target: 300, name: 'Observador Técnico', initials: 'OT' },
  { level: 2, target: 750, name: 'Engenheiro Prático', initials: 'EP' },
  { level: 3, target: 1500, name: 'Arquiteto Autônomo', initials: 'AA' },
  { level: 4, target: 3000, name: 'Núcleo Sintético', initials: 'NS' },
  { level: 5, target: 5500, name: 'Fronteira NERVIY', initials: 'FN' },
];

const SECRET_RE = /(AIza[0-9A-Za-z_\-]{12,}|sk-[0-9A-Za-z_\-]{10,}|ghp_[0-9A-Za-z]{10,}|github_pat_[0-9A-Za-z_]{10,}|Bearer\s+[A-Za-z0-9._\-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/gi;
const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;

function scrubText(raw, maxLen = 1200) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(SECRET_RE, '[redigido]')
    .replace(EMAIL_RE, '[email-removido]')
    .trim()
    .slice(0, maxLen);
}

function createZeroedProfile() {
  const skills = {};
  for (const key of SKILL_KEYS) {
    skills[key] = {
      key,
      label: SKILL_META[key].label,
      color: SKILL_META[key].color,
      value: 0,
      delta: 0,
      pendingDelta: 0,
    };
  }
  return {
    intelligencePoints: 0,
    previousPoints: 0,
    generation: 0,
    percent: 0,
    nextEvalTarget: MILESTONES[0].target,
    nextMilestoneName: MILESTONES[0].name,
    nextMilestoneInitials: MILESTONES[0].initials,
    skills,
    historyCurve: [{ points: 0, label: 'Início', ts: 0 }],
    paused: false,
    totalLessonsVerified: 0,
    totalVideosCompleted: 0,
    totalRewindsPerformed: 0,
    lastLearnedAt: 0,
  };
}

function createDefaultStore() {
  return {
    version: 1,
    updatedAt: Date.now(),
    profile: createZeroedProfile(),
    lessons: [],
    videoSessions: [],
    plans: [],
    bugAgent: {
      agentName: 'Agente de Bugs',
      enabled: true,
      paused: false,
      voiceLatencyThresholdMs: 1800,
      expectedVoiceProfile: '',
      lastSweepAt: 0,
      totalSweeps: 0,
      reports: [],
    },
    githubTarget: {
      owner: 'niyy7',
      repo: 'NERVIY-NERO',
      visibility: 'private',
      defaultBranch: 'main',
    },
  };
}

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {}
}

function readStore() {
  try {
    if (!fs.existsSync(SERVION_FILE)) {
      return createDefaultStore();
    }
    const parsed = JSON.parse(fs.readFileSync(SERVION_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return createDefaultStore();
    const base = createDefaultStore();
    const mergedSkills = { ...base.profile.skills };
    for (const key of SKILL_KEYS) {
      const saved = parsed.profile?.skills?.[key];
      if (saved && typeof saved === 'object') {
        mergedSkills[key] = {
          ...base.profile.skills[key],
          value: Math.max(0, Math.min(100, Number(saved.value) || 0)),
          delta: Math.max(0, Number(saved.delta) || 0),
          pendingDelta: Math.max(0, Number(saved.pendingDelta) || 0),
        };
      }
    }
    return {
      ...base,
      ...parsed,
      profile: {
        ...base.profile,
        ...(parsed.profile || {}),
        intelligencePoints: Math.max(0, Number(parsed.profile?.intelligencePoints) || 0),
        previousPoints: Math.max(0, Number(parsed.profile?.previousPoints) || 0),
        generation: Math.max(0, Math.floor(Number(parsed.profile?.generation) || 0)),
        percent: Math.max(0, Math.min(100, Number(parsed.profile?.percent) || 0)),
        skills: mergedSkills,
        historyCurve: Array.isArray(parsed.profile?.historyCurve) && parsed.profile.historyCurve.length > 0
          ? parsed.profile.historyCurve.slice(-60)
          : base.profile.historyCurve,
      },
      lessons: Array.isArray(parsed.lessons) ? parsed.lessons.slice(0, 120) : [],
      videoSessions: Array.isArray(parsed.videoSessions) ? parsed.videoSessions.slice(0, 40) : [],
      plans: Array.isArray(parsed.plans) ? parsed.plans.slice(0, 60) : [],
      bugAgent: {
        ...base.bugAgent,
        ...(parsed.bugAgent || {}),
        agentName: scrubText(String(parsed.bugAgent?.agentName || 'Agente de Bugs'), 48) || 'Agente de Bugs',
        reports: Array.isArray(parsed.bugAgent?.reports) ? parsed.bugAgent.reports.slice(0, 150) : [],
      },
      githubTarget: {
        owner: 'niyy7',
        repo: 'NERVIY-NERO',
        visibility: 'private',
        defaultBranch: 'main',
      },
    };
  } catch {
    return createDefaultStore();
  }
}

function writeStore(store) {
  ensureDataDir();
  store.updatedAt = Date.now();
  try {
    const tmp = `${SERVION_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, SERVION_FILE);
  } catch {
    try {
      fs.writeFileSync(SERVION_FILE, JSON.stringify(store, null, 2), 'utf8');
    } catch {}
  }
  return store;
}

function recomputeMilestones(profile) {
  const pts = Math.max(0, Number(profile.intelligencePoints) || 0);
  let milestone = MILESTONES[MILESTONES.length - 1];
  let prevTarget = 0;
  for (const m of MILESTONES) {
    if (pts < m.target) {
      milestone = m;
      break;
    }
    prevTarget = m.target;
  }
  const span = Math.max(1, milestone.target - prevTarget);
  const progress = pts >= MILESTONES[MILESTONES.length - 1].target
    ? 100
    : Math.max(0, Math.min(100, ((pts - prevTarget) / span) * 100));
  profile.generation = pts === 0 ? 0 : Math.max(1, MILESTONES.findIndex((m) => m.target === milestone.target) + 1);
  profile.nextEvalTarget = milestone.target;
  profile.nextMilestoneName = milestone.name;
  profile.nextMilestoneInitials = milestone.initials;
  profile.percent = Number(progress.toFixed(1));
  return profile;
}

function sanitizeSkillGains(rawGains) {
  const out = {};
  if (!rawGains || typeof rawGains !== 'object') return out;
  for (const key of SKILL_KEYS) {
    const val = Number(rawGains[key]);
    if (Number.isFinite(val) && val > 0) {
      out[key] = Number(Math.min(12, Math.max(0.1, val)).toFixed(1));
    }
  }
  return out;
}

function applyVerifiedLesson(store, input) {
  if (!input || input.verified !== true || input.learned !== true) {
    return { applied: false, reason: 'Lição não confirmada como aprendizado real — nenhum ponto somado.' };
  }
  const title = scrubText(String(input.title || ''), 120);
  const summary = scrubText(String(input.summary || ''), 1500);
  const extraTip = scrubText(String(input.extraTip || ''), 1200);
  if (!title || !summary) {
    return { applied: false, reason: 'Resumo ou título vazio.' };
  }

  const gains = sanitizeSkillGains(input.skillGains);
  let totalDelta = 0;
  const profile = store.profile;
  profile.previousPoints = profile.intelligencePoints;

  for (const key of SKILL_KEYS) {
    const gain = gains[key] || 0;
    if (gain > 0) {
      const sk = profile.skills[key];
      sk.value = Number(Math.min(100, sk.value + gain).toFixed(1));
      sk.delta = gain;
      sk.pendingDelta = 0;
      totalDelta += gain;
    }
  }

  const pointsAdded = Math.max(0, Math.round(totalDelta * 6));
  if (pointsAdded === 0) {
    return { applied: false, reason: 'Nenhum ganho mensurável de habilidade validado.' };
  }

  profile.intelligencePoints = Math.round(profile.intelligencePoints + pointsAdded);
  profile.totalLessonsVerified += 1;
  if (input.source === 'tutorial_video') profile.totalVideosCompleted += 1;
  profile.lastLearnedAt = Date.now();
  recomputeMilestones(profile);

  profile.historyCurve.push({
    points: profile.intelligencePoints,
    label: title.slice(0, 28),
    ts: Date.now(),
  });
  if (profile.historyCurve.length > 60) {
    profile.historyCurve = profile.historyCurve.slice(-60);
  }

  const lesson = {
    id: `lesson_${crypto.randomBytes(6).toString('hex')}`,
    source: ['tutorial_video', 'tutorial_image', 'distilled_ai_success'].includes(input.source)
      ? input.source
      : 'distilled_ai_success',
    title,
    summary,
    extraTip,
    sourceModel: scrubText(String(input.sourceModel || 'gemini-helium'), 64),
    skillGains: gains,
    pointsAdded,
    verified: true,
    learned: true,
    durationSec: Math.max(0, Number(input.durationSec) || 0),
    rewindCount: Math.max(0, Math.floor(Number(input.rewindCount) || 0)),
    createdAt: Date.now(),
  };

  store.lessons.unshift(lesson);
  if (store.lessons.length > 120) store.lessons = store.lessons.slice(0, 120);
  return { applied: true, lesson, pointsAdded };
}

function upsertBugReport(store, rawBug) {
  const categoryAllowed = ['security', 'voice_sync', 'voice_swap', 'interface', 'profile_visibility', 'api_error', 'console', 'media', 'regression', 'other'];
  const severityAllowed = ['low', 'medium', 'high', 'critical'];
  const title = scrubText(String(rawBug?.title || ''), 140);
  if (!title) return null;
  const category = categoryAllowed.includes(rawBug?.category) ? rawBug.category : 'other';
  const severity = severityAllowed.includes(rawBug?.severity) ? rawBug.severity : 'medium';
  const area = scrubText(String(rawBug?.area || 'App'), 80);
  const evidence = scrubText(String(rawBug?.evidence || ''), 600);
  const description = scrubText(String(rawBug?.description || title), 800);
  const fingerprint = scrubText(String(rawBug?.fingerprint || `${category}:${area}:${title.toLowerCase().slice(0, 48)}`), 160);

  const existing = store.bugAgent.reports.find((r) => r.fingerprint === fingerprint);
  const fixPrompt = scrubText(
    rawBug?.fixPrompt ||
      `Corrija este bug detectado pelo ${store.bugAgent.agentName} no NERVIY-NERO (respeitando GITHUB_RULES_GUARD.md / niyy7/NERVIY-NERO):\n` +
      `- Categoria: ${category}\n- Área: ${area}\n- Problema: ${description}\n- Evidência medida: ${evidence || 'Detectado em tempo real'}\n` +
      `Apresente um plano mínimo e seguro antes de alterar o código.`,
    1600
  );

  if (existing) {
    existing.lastSeenAt = Date.now();
    existing.occurrences = (existing.occurrences || 1) + 1;
    existing.evidence = evidence || existing.evidence;
    if (existing.status === 'resolved' && rawBug?.status !== 'resolved') {
      existing.status = 'persisting';
      existing.retestCount = (existing.retestCount || 0) + 1;
    } else if (rawBug?.status === 'resolved') {
      existing.status = 'resolved';
      existing.resolvedAt = Date.now();
    } else if (existing.occurrences > 1) {
      existing.status = 'persisting';
    }
    existing.fixPrompt = fixPrompt;
    return existing;
  }

  const report = {
    id: `bug_${crypto.randomBytes(5).toString('hex')}`,
    fingerprint,
    title,
    category,
    severity,
    area,
    description,
    evidence,
    status: rawBug?.status === 'resolved' ? 'resolved' : 'open',
    occurrences: 1,
    retestCount: 0,
    fixPrompt,
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
    resolvedAt: rawBug?.status === 'resolved' ? Date.now() : 0,
  };
  store.bugAgent.reports.unshift(report);
  if (store.bugAgent.reports.length > 150) {
    store.bugAgent.reports = store.bugAgent.reports.slice(0, 150);
  }
  return report;
}

function getPublicOverview(store, { isCreator = false } = {}) {
  return {
    ok: true,
    updatedAt: store.updatedAt,
    profile: store.profile,
    recentLessons: store.lessons.slice(0, 24),
    recentVideoSessions: store.videoSessions.slice(0, 12),
    plans: isCreator ? store.plans.slice(0, 20) : [],
    bugAgent: isCreator
      ? store.bugAgent
      : {
          agentName: store.bugAgent.agentName,
          enabled: store.bugAgent.enabled,
          paused: store.bugAgent.paused,
          lastSweepAt: store.bugAgent.lastSweepAt,
          totalSweeps: store.bugAgent.totalSweeps,
          reportsCount: store.bugAgent.reports.length,
        },
    githubTarget: store.githubTarget,
    creatorGuardNote: null,
  };
}

module.exports = {
  CREATOR_GITHUB_GUARD_NOTE,
  SKILL_KEYS,
  SKILL_META,
  MILESTONES,
  scrubText,
  createZeroedProfile,
  createDefaultStore,
  readStore,
  writeStore,
  recomputeMilestones,
  sanitizeSkillGains,
  applyVerifiedLesson,
  upsertBugReport,
  getPublicOverview,
};
