const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { GoogleGenAI } = require('@google/genai');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const AiVault = require('../lib/aiVaultCore');
const VoiceCore = require('../lib/voiceCore');
const CloudSyncCore = require('../lib/cloudSyncCore');
const { isAuthorized, getCurrentUserAsync } = require('./auth');

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const VOICE_META_FILE = path.join(DATA_DIR, 'nexus-voice-clone.json');
const VOICE_CACHE_DIR = path.join(DATA_DIR, 'voice-cache');
const VOICE_SAMPLES_DIR = path.join(DATA_DIR, 'voice-samples');
const CUSTOM_VOICES_FILE = path.join(DATA_DIR, 'custom-voices.json');

const GEMINI_API_KEY = String(process.env.GEMINI_API_KEY || '').trim();
const ttsAi = GEMINI_API_KEY
  ? new GoogleGenAI({
    apiKey: GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  })
  : null;

const DEFAULT_REF_WAV = path.join(ROOT_DIR, 'public', 'assets', 'voice', 'reze_cloned_ref.wav');
const DEFAULT_REF_MP3 = path.join(ROOT_DIR, 'public', 'assets', 'voice', 'reze_cloned_ref.mp3');
const PUBLIC_REF_MP3_URL = '/public/assets/voice/reze_cloned_ref.mp3';
const PUBLIC_REF_WAV_URL = '/public/assets/voice/reze_cloned_ref.wav';
const PUBLIC_SOURCE_VIDEO_URL = '/public/assets/aistudio/448124baadcf9cbe830f8587c9bc96ff_eb2263de.mp4';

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
      return { error: 'Corpo JSON inválido.' };
    }
  }
  return { data: body || {} };
}

const DEFAULT_CHATTERBOX_SPACE = 'https://resembleai-chatterbox-multilingual-tts.hf.space';
const HASAN_XTTS_SPACE = 'https://hasanbasbunar-voice-cloning-xtts-v2.hf.space';
const INNOAI_EDGE_SPACE = 'https://innoai-edge-tts-text-to-speech.hf.space';

function readVoiceCloneMeta() {
  const envSpace = String(process.env.NEXUS_HF_XTTS_SPACE_URL || '').trim();
  const base = {
    elevenlabsVoiceId: '',
    fishReferenceId: process.env.FISH_AUDIO_REFERENCE_ID || '',
    hfSpaceUrl: (!envSpace || /coqui-xtts\.hf\.space/i.test(envSpace)) ? DEFAULT_CHATTERBOX_SPACE : envSpace,
    customRefPath: '',
    customRefMp3Path: '',
    samples: [],
    updatedAt: null,
  };
  try {
    if (!fs.existsSync(VOICE_META_FILE)) return base;
    const raw = JSON.parse(fs.readFileSync(VOICE_META_FILE, 'utf8'));
    const merged = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
    if (!merged.hfSpaceUrl || /coqui-xtts\.hf\.space/i.test(merged.hfSpaceUrl)) {
      merged.hfSpaceUrl = DEFAULT_CHATTERBOX_SPACE;
    }
    merged.samples = Array.isArray(merged.samples)
      ? merged.samples.filter((s) => s && typeof s.id === 'string' && s.wavFile && fs.existsSync(s.wavFile))
      : [];
    return merged;
  } catch {
    return base;
  }
}

function writeVoiceCloneMeta(meta) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(VOICE_META_FILE, JSON.stringify({ ...meta, updatedAt: Date.now() }, null, 2), 'utf8');
  } catch {}
}

function readCustomVoices() {
  try {
    if (!fs.existsSync(CUSTOM_VOICES_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(CUSTOM_VOICES_FILE, 'utf8'));
    return Array.isArray(parsed?.voices) ? parsed.voices : (Array.isArray(parsed) ? parsed : []);
  } catch {
    return [];
  }
}

function upsertCustomVoice(record) {
  const existing = readCustomVoices();
  const idx = existing.findIndex((v) => v && v.id === record.id);
  const next = idx >= 0
    ? existing.map((v, i) => (i === idx ? { ...v, ...record } : v))
    : [record, ...existing];
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${CUSTOM_VOICES_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, updatedAt: Date.now(), voices: next.slice(0, 120) }, null, 2), 'utf8');
  fs.renameSync(tmp, CUSTOM_VOICES_FILE);
  return record;
}

function resolveElevenLabsEnvKey(vault) {
  const envKey = String(process.env.ELEVENLABS_API_KEY || '').trim();
  if (envKey) return envKey;
  return String(AiVault.resolveProviderKey('elevenlabs', vault)?.apiKey || '').trim();
}

function resolveSafeSamplePath(fileName) {
  const baseDir = path.resolve(VOICE_SAMPLES_DIR);
  const cleanName = path.basename(String(fileName || ''));
  if (!cleanName || cleanName.includes('..') || cleanName.includes('\0')) {
    throw new Error('Nome de amostra inválido.');
  }
  const target = path.resolve(baseDir, cleanName);
  if (!target.startsWith(baseDir + path.sep)) {
    throw new Error('Caminho de amostra fora do diretório seguro.');
  }
  return target;
}

function getReferenceWavPath() {
  const meta = readVoiceCloneMeta();
  if (meta.customRefPath && fs.existsSync(meta.customRefPath)) return meta.customRefPath;
  if (fs.existsSync(DEFAULT_REF_WAV)) return DEFAULT_REF_WAV;
  return '';
}

function getReferenceMp3Path() {
  const meta = readVoiceCloneMeta();
  if (meta.customRefMp3Path && fs.existsSync(meta.customRefMp3Path)) return meta.customRefMp3Path;
  if (fs.existsSync(DEFAULT_REF_MP3)) return DEFAULT_REF_MP3;
  return getReferenceWavPath();
}

function clearVoiceCache() {
  try {
    if (!fs.existsSync(VOICE_CACHE_DIR)) return 0;
    let removed = 0;
    for (const file of fs.readdirSync(VOICE_CACHE_DIR)) {
      if (/\.(mp3|wav|json)$/i.test(file)) {
        try {
          fs.unlinkSync(path.join(VOICE_CACHE_DIR, file));
          removed += 1;
        } catch {}
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

function countCacheFiles() {
  try {
    if (!fs.existsSync(VOICE_CACHE_DIR)) return 0;
    return fs.readdirSync(VOICE_CACHE_DIR).filter((f) => /\.(mp3|wav)$/i.test(f)).length;
  } catch {
    return 0;
  }
}

async function rebuildMergedReferenceFromSamples(samples = []) {
  const valid = samples.filter((s) => s && s.wavFile && fs.existsSync(s.wavFile));
  const customWavPath = path.join(DATA_DIR, 'custom-voice-ref.wav');
  const customMp3Path = path.join(DATA_DIR, 'custom-voice-ref.mp3');

  if (valid.length === 0) {
    try { if (fs.existsSync(customWavPath)) fs.unlinkSync(customWavPath); } catch {}
    try { if (fs.existsSync(customMp3Path)) fs.unlinkSync(customMp3Path); } catch {}
    return { customRefPath: '', customRefMp3Path: '' };
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (valid.length === 1) {
    fs.copyFileSync(valid[0].wavFile, customWavPath);
    if (valid[0].mp3File && fs.existsSync(valid[0].mp3File)) {
      fs.copyFileSync(valid[0].mp3File, customMp3Path);
    } else {
      await execFileAsync('ffmpeg', ['-y', '-i', customWavPath, '-codec:a', 'libmp3lame', '-b:a', '192k', customMp3Path], { timeout: 15000 });
    }
    return { customRefPath: customWavPath, customRefMp3Path: customMp3Path };
  }

  const ffArgs = ['-y'];
  for (const s of valid.slice(0, 8)) {
    ffArgs.push('-i', s.wavFile);
  }
  const n = Math.min(valid.length, 8);
  const inputsLabel = Array.from({ length: n }, (_, i) => `[${i}:a]`).join('');
  ffArgs.push(
    '-filter_complex', `${inputsLabel}concat=n=${n}:v=0:a=1[outa]`,
    '-map', '[outa]',
    '-ac', '1',
    '-ar', '24000',
    customWavPath,
  );
  await execFileAsync('ffmpeg', ffArgs, { timeout: 30000 });
  await execFileAsync('ffmpeg', ['-y', '-i', customWavPath, '-codec:a', 'libmp3lame', '-b:a', '192k', customMp3Path], { timeout: 15000 });
  return { customRefPath: customWavPath, customRefMp3Path: customMp3Path };
}

async function ensureElevenLabsClonedVoice(apiKey) {
  const meta = readVoiceCloneMeta();
  if (meta.elevenlabsVoiceId) return meta.elevenlabsVoiceId;

  const form = new FormData();
  form.append('name', 'NEXUS Cloned Voice');
  form.append('description', `Voz clonada multi-amostra do Criador ${Accounts.CREATOR_NAME} (${Accounts.CREATOR_EMAIL}).`);

  const validSamples = (meta.samples || []).filter((s) => s && (s.mp3File || s.wavFile) && fs.existsSync(s.mp3File || s.wavFile));
  if (validSamples.length > 0) {
    validSamples.slice(0, 8).forEach((s, idx) => {
      const fPath = (s.mp3File && fs.existsSync(s.mp3File)) ? s.mp3File : s.wavFile;
      const ext = path.extname(fPath).toLowerCase() === '.wav' ? 'wav' : 'mp3';
      const mime = ext === 'wav' ? 'audio/wav' : 'audio/mpeg';
      form.append('files', new Blob([fs.readFileSync(fPath)], { type: mime }), `sample_${idx + 1}.${ext}`);
    });
  } else {
    const refPath = getReferenceMp3Path();
    if (!refPath) throw new Error('Amostra de voz extraída não encontrada no servidor.');
    const ext = path.extname(refPath).toLowerCase() === '.wav' ? 'wav' : 'mp3';
    const mime = ext === 'wav' ? 'audio/wav' : 'audio/mpeg';
    form.append('files', new Blob([fs.readFileSync(refPath)], { type: mime }), `reze_cloned_ref.${ext}`);
  }

  const res = await fetch('https://api.elevenlabs.io/v1/voices/add', {
    method: 'POST',
    headers: { 'xi-api-key': apiKey },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.voice_id) {
    throw new Error(data?.detail?.message || data?.detail || `ElevenLabs clone error (${res.status})`);
  }
  writeVoiceCloneMeta({ ...meta, elevenlabsVoiceId: data.voice_id });
  return data.voice_id;
}

async function synthesizeWithElevenLabs(text, apiKey) {
  const voiceId = await ensureElevenLabsClonedVoice(apiKey);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.92,
        style: 0.35,
        use_speaker_boost: true,
      },
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ElevenLabs TTS (${res.status}): ${errText.slice(0, 140)}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { buffer: buf, mime: 'audio/mpeg', ext: 'mp3', engine: 'elevenlabs', voiceId };
}

async function synthesizeWithFishAudio(text, apiKey, policy = {}) {
  const meta = readVoiceCloneMeta();
  const referenceId = (policy.preferredModel && policy.preferredModel !== 'default' ? policy.preferredModel : '')
    || meta.fishReferenceId
    || process.env.FISH_AUDIO_REFERENCE_ID
    || '';
  if (!referenceId) {
    throw new Error('Fish Audio exige um reference_id configurado no Cofre ou na política.');
  }
  const res = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      model: 's3-pro',
    },
    body: JSON.stringify({
      text,
      reference_id: referenceId,
      format: 'mp3',
      normalize: true,
      latency: 'balanced',
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Fish Audio TTS (${res.status}): ${errText.slice(0, 140)}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { buffer: buf, mime: 'audio/mpeg', ext: 'mp3', engine: 'fishaudio', referenceId };
}

async function uploadRefAudioToGradioSpace(baseUrl, authHeaders = {}) {
  const refPath = getReferenceWavPath();
  if (!refPath) throw new Error('Amostra de voz WAV não encontrada.');
  const wavBuf = fs.readFileSync(refPath);
  const uploadForm = new FormData();
  uploadForm.append('files', new Blob([wavBuf], { type: 'audio/wav' }), 'reze_cloned_ref.wav');
  const uploadRes = await fetch(`${baseUrl}/gradio_api/upload`, {
    method: 'POST',
    headers: authHeaders,
    body: uploadForm,
    signal: AbortSignal.timeout(15000),
  });
  if (!uploadRes.ok) {
    throw new Error(`Gradio upload HTTP ${uploadRes.status}`);
  }
  const uploaded = await uploadRes.json().catch(() => null);
  const uploadedPath = Array.isArray(uploaded) ? uploaded[0] : '';
  if (!uploadedPath) {
    throw new Error('Falha ao enviar referência vocal para servidor gratuito.');
  }
  return uploadedPath;
}

async function callGradioEndpointAndFetchAudio(baseUrl, fnPath, payloadData, authHeaders = {}, timeoutMs = 35000, engineTag = 'gradio-tts') {
  const callRes = await fetch(`${baseUrl}/gradio_api/call/${fnPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({ data: payloadData }),
    signal: AbortSignal.timeout(15000),
  });
  if (!callRes.ok) {
    throw new Error(`${engineTag} call HTTP ${callRes.status}`);
  }
  const callData = await callRes.json().catch(() => ({}));
  const eventId = callData?.event_id;
  if (!eventId) throw new Error(`${engineTag} não retornou event_id.`);

  const streamRes = await fetch(`${baseUrl}/gradio_api/call/${fnPath}/${encodeURIComponent(eventId)}`, {
    headers: authHeaders,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!streamRes.ok) {
    throw new Error(`${engineTag} stream HTTP ${streamRes.status}`);
  }
  const sseText = await streamRes.text();
  const lines = sseText.split('\n');
  let sawComplete = false;
  let parsed = null;
  for (const line of lines) {
    if (/^event:\s*complete/i.test(line)) {
      sawComplete = true;
      continue;
    }
    if (sawComplete && line.startsWith('data:')) {
      try {
        parsed = JSON.parse(line.slice(5).trim());
      } catch {}
      break;
    }
  }
  if (!parsed) {
    throw new Error(`${engineTag} ocupado ou sem saída de áudio no momento.`);
  }
  const audioEntry = Array.isArray(parsed)
    ? parsed.find((x) => x && typeof x === 'object' && (x.url || x.path))
    : null;
  if (!audioEntry) throw new Error(`Saída de áudio não encontrada em ${engineTag}.`);

  const audioUrl = audioEntry.url || `${baseUrl}/gradio_api/file=${audioEntry.path}`;
  const fileRes = await fetch(audioUrl, { headers: authHeaders, signal: AbortSignal.timeout(20000) });
  if (!fileRes.ok) throw new Error(`Falha ao baixar áudio de ${engineTag}.`);
  const buf = Buffer.from(await fileRes.arrayBuffer());
  if (!buf || buf.length < 256) throw new Error(`Áudio vazio retornado por ${engineTag}.`);
  const isMp3 = /\.mp3(\?|$)/i.test(audioUrl);
  return {
    buffer: buf,
    mime: isMp3 ? 'audio/mpeg' : 'audio/wav',
    ext: isMp3 ? 'mp3' : 'wav',
    engine: engineTag,
  };
}

async function synthesizeWithChatterboxMultilingual(text, hfToken = '', spaceOverride = '') {
  const baseUrl = String(spaceOverride || DEFAULT_CHATTERBOX_SPACE).replace(/\/+$/, '');
  const authHeaders = hfToken ? { Authorization: `Bearer ${hfToken}` } : {};
  const uploadedPath = await uploadRefAudioToGradioSpace(baseUrl, authHeaders);
  const fileObj = { path: uploadedPath, meta: { _type: 'gradio.FileData' } };
  // Verified 7-arg schema for resembleai-chatterbox-multilingual-tts.hf.space/gradio_api/call/generate_tts_audio:
  // [text_input, language_id, audio_prompt_path_input, exaggeration_input, temperature_input, seed_num_input, cfgw_input]
  return callGradioEndpointAndFetchAudio(
    baseUrl,
    'generate_tts_audio',
    [text, 'pt', fileObj, 0.58, 0.58, 0, 0.65],
    authHeaders,
    15000,
    'chatterbox-cloning'
  );
}

async function synthesizeWithHasanXtts(text, hfToken = '') {
  const authHeaders = hfToken ? { Authorization: `Bearer ${hfToken}` } : {};
  const uploadedPath = await uploadRefAudioToGradioSpace(HASAN_XTTS_SPACE, authHeaders);
  const fileUrl = `${HASAN_XTTS_SPACE}/gradio_api/file=${uploadedPath}`;
  const payload19 = [
    text,
    fileUrl,
    false,
    'Portuguese',
    0.75,
    1.0,
    50,
    0.85,
    5.0,
    true,
    false,
    'none',
    'medium',
    0,
    'high',
    true,
    false,
    0.8,
    0.9,
  ];
  return callGradioEndpointAndFetchAudio(
    HASAN_XTTS_SPACE,
    'voice_clone_synthesis',
    payload19,
    authHeaders,
    13000,
    'hasan-xtts-v2'
  );
}

async function synthesizeWithEdgeNeuralFemale(text, preset = 'reze_suave') {
  const rateAdj = preset === 'narracao_calma' ? -5 : (preset === 'clara_conversa' ? 3 : -1);
  const pitchAdj = preset === 'narracao_calma' ? 5 : 8;
  const voices = [
    'pt-BR-FranciscaNeural - pt-BR (Female)',
    'pt-BR-ThalitaMultilingualNeural - pt-BR (Female)',
  ];
  let lastErr = null;
  for (const voiceLabel of voices) {
    try {
      return await callGradioEndpointAndFetchAudio(
        INNOAI_EDGE_SPACE,
        'tts_interface',
        [text, voiceLabel, rateAdj, pitchAdj],
        {},
        13000,
        'edge-neural-ptbr'
      );
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Edge Neural indisponível.');
}

async function synthesizeWithGeminiTts(text, preset = 'nero_velvet_formal', opts = {}) {
  if (!ttsAi) {
    throw new Error('GEMINI_API_KEY não configurada para Gemini Neural TTS.');
  }
  const direction = VoiceCore.buildSpeechDirection(
    opts.voiceProfile || preset || 'nero_velvet_formal',
    text,
    opts.emotion || ''
  );
  const customStyle = String(opts.stylePrompt || '').trim();
  const finalStyle = customStyle
    ? `${customStyle} Emoção atual da frase: ${VoiceCore.EMOTION_STYLE_MAP[direction.emotion] || VoiceCore.EMOTION_STYLE_MAP.neutro}.`
    : direction.style;
  const baseVoice = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'].includes(opts.baseVoice)
    ? opts.baseVoice
    : direction.baseVoice;

  const interaction = await ttsAi.interactions.create({
    model: 'gemini-3.8-flash-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style: finalStyle,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'pt-BR',
          voice: baseVoice,
        },
      ],
    },
    store: false,
  });

  const base64Audio = interaction?.output_audio?.data
    || (Array.isArray(interaction?.outputs) ? interaction.outputs.find((o) => o?.type === 'audio' && o?.data)?.data : '');
  if (!base64Audio) {
    throw new Error('Gemini 3.8 TTS não retornou áudio.');
  }
  const buf = Buffer.from(base64Audio, 'base64');
  if (buf.length < 256) throw new Error('Áudio WAV vazio do Gemini TTS.');
  return {
    buffer: buf,
    mime: 'audio/wav',
    ext: 'wav',
    engine: 'gemini-3.8-flash-tts',
    baseVoice,
    emotion: direction.emotion,
    isClone: false,
  };
}

async function designPreviewWithElevenLabs(voiceDescription, sampleText, apiKey) {
  const res = await fetch('https://api.elevenlabs.io/v1/text-to-voice/design', {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      voice_description: String(voiceDescription || '').slice(0, 1000),
      text: String(sampleText || 'Olá, esta é uma prévia da minha nova voz personalizada em português.').slice(0, 1000),
    }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.detail?.message || data?.detail || `ElevenLabs Voice Design (${res.status})`;
    throw new Error(String(msg).slice(0, 220));
  }
  const preview = Array.isArray(data?.previews) ? data.previews[0] : null;
  if (!preview?.audio_base_64) {
    throw new Error('ElevenLabs não retornou prévia de áudio.');
  }
  return {
    audioBase64: preview.audio_base_64,
    mimeType: 'audio/mpeg',
    generatedVoiceId: String(preview.generated_voice_id || ''),
    provider: 'elevenlabs',
  };
}

async function synthesizeWithFreeCloningSpaces(text, hfToken = '', customSpaceUrl = '') {
  const meta = readVoiceCloneMeta();
  const preferredSpace = String(customSpaceUrl || meta.hfSpaceUrl || DEFAULT_CHATTERBOX_SPACE).replace(/\/+$/, '');
  const cleanSpace = /coqui-xtts\.hf\.space/i.test(preferredSpace) ? DEFAULT_CHATTERBOX_SPACE : preferredSpace;

  const attempts = [];
  if (cleanSpace.includes('hasanbasbunar')) {
    attempts.push(() => synthesizeWithHasanXtts(text, hfToken));
    attempts.push(() => synthesizeWithChatterboxMultilingual(text, hfToken, DEFAULT_CHATTERBOX_SPACE));
  } else {
    attempts.push(() => synthesizeWithChatterboxMultilingual(text, hfToken, cleanSpace));
    attempts.push(() => synthesizeWithHasanXtts(text, hfToken));
  }

  let lastErr = null;
  for (const fn of attempts) {
    try {
      const out = await fn();
      if (out?.buffer?.length > 256) return { ...out, isClone: true };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Servidores gratuitos de clonagem XTTS/Chatterbox ocupados no momento.');
}

const ENGINE_CIRCUIT = new Map();
let lastHealthyHumanEngine = '';

function isEngineCoolingDown(engineId) {
  const rec = ENGINE_CIRCUIT.get(engineId);
  return Boolean(rec && rec.cooldownUntil > Date.now());
}

function markEngineSuccess(engineId, isStickyPreferred = true) {
  ENGINE_CIRCUIT.set(engineId, { fails: 0, cooldownUntil: 0, lastOkAt: Date.now() });
  if (isStickyPreferred) lastHealthyHumanEngine = engineId;
}

function markEngineFailure(engineId) {
  const prev = ENGINE_CIRCUIT.get(engineId) || { fails: 0, cooldownUntil: 0, lastOkAt: 0 };
  const fails = prev.fails + 1;
  // HF free spaces sleep/queue for a while; cool down quickly so voice stays fast & consistent.
  const cooldownMs = engineId === 'huggingface-xtts'
    ? Math.min(180000, 55000 * fails)
    : Math.min(60000, 18000 * fails);
  ENGINE_CIRCUIT.set(engineId, { fails, cooldownUntil: Date.now() + cooldownMs, lastOkAt: prev.lastOkAt });
  if (lastHealthyHumanEngine === engineId && fails >= 2) {
    lastHealthyHumanEngine = '';
  }
}

function sendVoiceAudio(res, buf, mime, engine, isClone, fallbackReason = '') {
  res.statusCode = 200;
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Nexus-Voice-Engine', String(engine || 'unknown'));
  res.setHeader('X-Nexus-Voice-Is-Clone', isClone ? 'true' : 'false');
  if (lastHealthyHumanEngine) {
    res.setHeader('X-Nexus-Voice-Sticky', lastHealthyHumanEngine);
  }
  if (fallbackReason) {
    res.setHeader('X-Nexus-Voice-Fallback-Reason', encodeURIComponent(String(fallbackReason).slice(0, 260)));
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.end(buf);
}

module.exports = async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/voice', 'http://localhost');
  const queryAction = url.searchParams.get('action') || '';
  const currentUser = await getCurrentUserAsync(req, res);
  if (currentUser === undefined) return;
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);

  if (req.method === 'GET') {
    if (queryAction === 'reference_audio') {
      const refFile = getReferenceMp3Path();
      if (!refFile || !fs.existsSync(refFile)) {
        return sendJson(res, 404, { error: 'Amostra vocal não encontrada.' });
      }
      const isWav = /\.wav$/i.test(refFile);
      res.statusCode = 200;
      res.setHeader('Content-Type', isWav ? 'audio/wav' : 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(fs.readFileSync(refFile));
    }

    if (queryAction === 'catalog') {
      const vault = AiVault.readVault();
      const elKey = resolveElevenLabsEnvKey(vault);
      const customVoices = readCustomVoices().map((v) => ({
        id: v.id,
        label: v.label,
        provider: v.provider,
        baseVoice: v.baseVoice,
        externalVoiceId: v.externalVoiceId || '',
        stylePrompt: v.stylePrompt,
        settings: v.settings,
        ownerDisplayName: v.ownerDisplayName,
        ownerHandle: v.ownerHandle,
        hasUploadedSample: Boolean(v.hasUploadedSample),
        consentAccepted: Boolean(v.consentAccepted),
        createdAt: v.createdAt,
        isMine: Boolean(currentUser && String(v.ownerUid || '') === String(currentUser.id || currentUser.uid || '')),
      }));
      return sendJson(res, 200, {
        ok: true,
        presets: VoiceCore.CHARACTER_VOICE_CATALOG,
        neroPreset: VoiceCore.VOICE_PRESETS.nero_velvet_formal,
        customVoices,
        providers: {
          geminiVoiceDesign: {
            configured: Boolean(ttsAi),
            model: 'gemini-3.8-flash-tts',
            label: 'Voice Design Nativo (Padrão)',
          },
          elevenlabs: {
            configured: Boolean(elKey),
            label: 'ElevenLabs (Opcional no Servidor)',
            statusNote: elKey
              ? 'Ativo via configuração segura do servidor.'
              : 'Para habilitar, defina ELEVENLABS_API_KEY nas variáveis do servidor.',
          },
        },
      });
    }

    const vault = AiVault.readVault();
    const meta = readVoiceCloneMeta();
    const elKey = resolveElevenLabsEnvKey(vault);
    const fishKey = AiVault.resolveProviderKey('fishaudio', vault).apiKey;
    const hfKey = AiVault.resolveProviderKey('huggingface_tts', vault).apiKey || AiVault.resolveProviderKey('huggingface', vault).apiKey;
    const hasCustomSample = Boolean((meta.samples || []).length > 0 || (meta.customRefPath && fs.existsSync(meta.customRefPath)));
    const activeMp3Url = `/api/voice?action=reference_audio&v=${meta.updatedAt || 'reze3'}`;
    const publicSamples = (meta.samples || []).map((s) => ({
      id: s.id,
      fileName: s.fileName,
      durationSec: s.durationSec,
      bytes: s.bytes,
      addedAt: s.addedAt,
    }));
    const totalDurationSec = Number(publicSamples.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0).toFixed(1));

    return sendJson(res, 200, {
      ok: true,
      action: queryAction || 'status',
      referenceAvailable: Boolean(getReferenceWavPath()),
      hasCustomSample,
      sampleCount: publicSamples.length,
      totalDurationSec,
      samples: publicSamples,
      referenceMp3Url: activeMp3Url || PUBLIC_REF_MP3_URL,
      referenceWavUrl: PUBLIC_REF_WAV_URL,
      sourceVideoUrl: PUBLIC_SOURCE_VIDEO_URL,
      cachedClips: countCacheFiles(),
      customVoicesCount: readCustomVoices().length,
      engines: {
        elevenlabs: { configured: Boolean(elKey), voiceId: meta.elevenlabsVoiceId || '' },
        fishaudio: { configured: Boolean(fishKey && meta.fishReferenceId), referenceId: meta.fishReferenceId || '' },
        huggingfaceXtts: { available: true, hasToken: Boolean(hfKey), spaceUrl: meta.hfSpaceUrl },
        geminiTts: { configured: Boolean(ttsAi), model: 'gemini-3.8-flash-tts' },
        edgeNeuralPtBr: { available: true, voices: ['pt-BR-FranciscaNeural', 'pt-BR-ThalitaMultilingualNeural'] },
      },
      isCreator,
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!ApiSecurity.checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }

  if (!isAuthorized(req) && !currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = String(body.action || queryAction || 'synthesize');

  if (postAction === 'design_voice_preview') {
    const provider = body.provider === 'elevenlabs' ? 'elevenlabs' : 'gemini_voice_design';
    const stylePrompt = String(body.stylePrompt || '').trim().slice(0, 800);
    const sampleText = String(body.sampleText || 'Olá! Esta é uma prévia da minha voz original criada no app.').trim().slice(0, 420);
    if (stylePrompt.length < 10) {
      return sendJson(res, 400, { error: 'Descreva o estilo da voz com pelo menos 10 caracteres.' });
    }
    try {
      if (provider === 'elevenlabs') {
        const vault = AiVault.readVault();
        const elKey = resolveElevenLabsEnvKey(vault);
        if (!elKey) {
          return sendJson(res, 400, {
            error: 'ElevenLabs não está configurado no servidor (ELEVENLABS_API_KEY). Use o Voice Design nativo ou configure a chave no ambiente do servidor.',
          });
        }
        const designed = await designPreviewWithElevenLabs(stylePrompt, sampleText, elKey);
        return sendJson(res, 200, { ok: true, ...designed });
      }
      if (!ttsAi) {
        return sendJson(res, 503, { error: 'GEMINI_API_KEY não configurada para Voice Design nativo.' });
      }
      const out = await synthesizeWithGeminiTts(sampleText, 'nero_velvet_formal', {
        stylePrompt,
        baseVoice: String(body.baseVoice || 'Kore'),
        emotion: String(body.emotion || 'neutro'),
      });
      return sendJson(res, 200, {
        ok: true,
        provider: 'gemini_voice_design',
        audioBase64: out.buffer.toString('base64'),
        mimeType: out.mime,
        baseVoice: out.baseVoice,
      });
    } catch (err) {
      return sendJson(res, 502, { error: err?.message || 'Falha ao gerar prévia da voz.' });
    }
  }

  if (postAction === 'save_custom_voice') {
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para salvar uma voz no seu perfil real.' });
    }
    try {
      const record = VoiceCore.buildCustomVoiceRecord({
        label: body.label,
        provider: body.provider,
        baseVoice: body.baseVoice,
        externalVoiceId: body.externalVoiceId,
        stylePrompt: body.stylePrompt,
        rate: body.rate,
        pitch: body.pitch,
        stability: body.stability,
        similarity: body.similarity,
        hasUploadedSample: body.hasUploadedSample,
        consentAccepted: body.consentAccepted,
      }, currentUser);
      upsertCustomVoice(record);
      return sendJson(res, 200, {
        ok: true,
        voice: {
          ...record,
          ownerUid: undefined,
          isMine: true,
        },
        message: `Voz "${record.label}" salva automaticamente no seu perfil (${record.ownerDisplayName}).`,
      });
    } catch (err) {
      return sendJson(res, 400, { error: err?.message || 'Dados inválidos para salvar voz.' });
    }
  }

  if (postAction === 'merge_custom_voices') {
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para sincronizar suas vozes.' });
    }
    const currentUserId = String(currentUser.id || currentUser.uid || '').trim();
    const incoming = Array.isArray(body.voices) ? body.voices.slice(0, 120) : [];
    const existing = readCustomVoices();
    const existingById = new Map(existing.filter((v) => v && v.id).map((v) => [String(v.id), v]));
    const cleanIncoming = [];
    for (const v of incoming) {
      if (!v || typeof v.id !== 'string' || typeof v.label !== 'string') continue;
      const safeId = CloudSyncCore.sanitizeDocId(v.id || v.voiceId, 'vc');
      const incomingOwner = String(v.ownerId || v.ownerUid || '').trim().slice(0, 128);
      const existingMatch = existingById.get(safeId);
      // Never allow non-creators to overwrite another user's voice or impersonate another ownerUid.
      if (!isCreator) {
        if (existingMatch && existingMatch.ownerUid && String(existingMatch.ownerUid) !== currentUserId) {
          continue;
        }
        if (incomingOwner && incomingOwner !== currentUserId) {
          continue;
        }
      }
      const effectiveOwnerUid = isCreator
        ? (incomingOwner || (existingMatch ? String(existingMatch.ownerUid || '') : currentUserId))
        : currentUserId;
      cleanIncoming.push({
        id: safeId,
        label: String(v.label).trim().slice(0, 80),
        provider: v.provider === 'elevenlabs' ? 'elevenlabs' : 'gemini_voice_design',
        baseVoice: String(v.baseVoice || 'Kore').slice(0, 40),
        externalVoiceId: String(v.externalVoiceId || '').slice(0, 128),
        stylePrompt: String(v.stylePrompt || '').slice(0, 1000),
        settings: {
          rate: Number.isFinite(Number(v.rate)) ? Math.max(0.5, Math.min(2, Number(v.rate))) : 0.95,
          pitch: Number.isFinite(Number(v.pitch)) ? Math.max(0.5, Math.min(2, Number(v.pitch))) : 1.0,
          stability: Number.isFinite(Number(v.stability)) ? Math.max(0, Math.min(1, Number(v.stability))) : 0.5,
          similarity: Number.isFinite(Number(v.similarity)) ? Math.max(0, Math.min(1, Number(v.similarity))) : 0.78,
        },
        ownerUid: effectiveOwnerUid,
        ownerDisplayName: String(v.ownerDisplayName || 'Criador').slice(0, 80),
        ownerHandle: String(v.ownerHandle || '').slice(0, 60),
        visibility: v.visibility === 'private' ? 'private' : 'public',
        hasUploadedSample: Boolean(v.hasUploadedSample),
        consentAccepted: Boolean(v.consentAccepted),
        createdAt: Number(v.createdAt || v.clientUpdatedMs || Date.now()),
        updatedAt: Number(v.clientUpdatedMs || v.updatedAt || Date.now()),
      });
    }
    const merged = CloudSyncCore.mergeCustomVoicesSafe(existing, cleanIncoming).slice(0, 120);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${CUSTOM_VOICES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, updatedAt: Date.now(), voices: merged }, null, 2), 'utf8');
    fs.renameSync(tmp, CUSTOM_VOICES_FILE);
    const publicVoices = merged
      .filter((v) => isCreator || v.visibility !== 'private' || String(v.ownerUid || '') === currentUserId)
      .map((v) => ({
        ...v,
        ownerUid: undefined,
        isMine: Boolean(currentUserId && String(v.ownerUid || '') === currentUserId),
      }));
    return sendJson(res, 200, { ok: true, total: publicVoices.length, voices: publicVoices });
  }

  if (postAction === 'elevenlabs_add_consented_voice') {
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para enviar uma amostra de voz autorizada.' });
    }
    if (body.consentAccepted !== true) {
      return sendJson(res, 400, {
        error: 'É obrigatório confirmar que você é titular ou possui autorização explícita da pessoa para usar esta voz.',
      });
    }
    const vault = AiVault.readVault();
    const elKey = resolveElevenLabsEnvKey(vault);
    if (!elKey) {
      return sendJson(res, 400, {
        error: 'ElevenLabs não está configurado no servidor (ELEVENLABS_API_KEY).',
      });
    }
    const rawDataUrl = String(body.dataUrl || '').trim();
    const match = rawDataUrl.match(/^data:(audio\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      return sendJson(res, 400, { error: 'Envie um arquivo de áudio válido (.mp3, .wav, .ogg, .m4a).' });
    }
    const audioBuf = Buffer.from(match[2], 'base64');
    if (audioBuf.length < 2048 || audioBuf.length > 12 * 1024 * 1024) {
      return sendJson(res, 400, { error: 'O áudio deve ter entre 2 KB e 12 MB.' });
    }
    const label = String(body.label || '').trim().slice(0, 64);
    if (!label) {
      return sendJson(res, 400, { error: 'Informe um nome para a voz.' });
    }
    try {
      const form = new FormData();
      form.append('name', label);
      form.append('description', `Criada com consentimento por ${currentUser.displayName || currentUser.name || currentUser.handle || 'usuário'} no NERVIY-NERO.`);
      form.append('files', new Blob([audioBuf], { type: match[1] }), 'authorized_sample.mp3');
      const elRes = await fetch('https://api.elevenlabs.io/v1/voices/add', {
        method: 'POST',
        headers: { 'xi-api-key': elKey },
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      const elData = await elRes.json().catch(() => ({}));
      if (!elRes.ok || !elData?.voice_id) {
        const msg = elData?.detail?.message || elData?.detail || `Recusado pela API ElevenLabs (${elRes.status}).`;
        return sendJson(res, elRes.status === 403 ? 403 : 400, { error: String(msg).slice(0, 240) });
      }
      const record = VoiceCore.buildCustomVoiceRecord({
        label,
        provider: 'elevenlabs',
        externalVoiceId: elData.voice_id,
        stylePrompt: body.stylePrompt || 'Voz própria/autorizada via ElevenLabs com consentimento registrado.',
        hasUploadedSample: true,
        consentAccepted: true,
      }, currentUser);
      upsertCustomVoice(record);
      return sendJson(res, 200, {
        ok: true,
        voice: { ...record, ownerUid: undefined, isMine: true },
        message: `Voz autorizada "${record.label}" criada e vinculada ao seu perfil (${record.ownerDisplayName}).`,
      });
    } catch (err) {
      return sendJson(res, 502, { error: err?.message || 'Falha ao comunicar com ElevenLabs.' });
    }
  }

  if (postAction === 'upload_sample') {
    if (!currentUser || !isCreator) {
      return sendJson(res, 403, { error: `Apenas o Criador (${Accounts.CREATOR_NAME} · ${Accounts.CREATOR_EMAIL}) pode gerenciar amostras de voz.` });
    }
    const rawDataUrl = String(body.dataUrl || '').trim();
    const match = rawDataUrl.match(/^data:(audio|video)\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      return sendJson(res, 400, { error: 'Envie um arquivo de vídeo (.mp4/.webm/.mov) ou áudio (.wav/.mp3/.ogg) válido.' });
    }
    const inputBuf = Buffer.from(match[2], 'base64');
    if (inputBuf.length < 1024 || inputBuf.length > 26 * 1024 * 1024) {
      return sendJson(res, 400, { error: 'O arquivo deve ter entre 1 KB e 26 MB.' });
    }

    const meta = readVoiceCloneMeta();
    const mode = body.mode === 'replace' ? 'replace' : 'append';
    if (mode === 'append' && (meta.samples || []).length >= 8) {
      return sendJson(res, 400, { error: 'Limite de 8 amostras simultâneas atingido. Remova alguma amostra antes de adicionar outra.' });
    }

    const tmpIn = path.join(os.tmpdir(), `nexus-voice-in-${Date.now()}.bin`);
    const sampleId = `smp_${crypto.randomBytes(5).toString('hex')}`;
    try {
      fs.mkdirSync(VOICE_SAMPLES_DIR, { recursive: true });
      fs.writeFileSync(tmpIn, inputBuf);
      const sampleWav = resolveSafeSamplePath(`${sampleId}.wav`);
      const sampleMp3 = resolveSafeSamplePath(`${sampleId}.mp3`);

      await execFileAsync('ffmpeg', [
        '-y',
        '-i', tmpIn,
        '-vn',
        '-ac', '1',
        '-ar', '24000',
        '-t', '25',
        '-af', 'silenceremove=start_periods=1:start_silence=0.2:start_threshold=-34dB,highpass=f=90,lowpass=f=11000,afftdn=nf=-24,equalizer=f=3000:t=q:w=1.2:g=2.4,loudnorm=I=-16:TP=-1.5:LRA=8',
        sampleWav,
      ], { timeout: 25000 });
      await execFileAsync('ffmpeg', [
        '-y',
        '-i', sampleWav,
        '-codec:a', 'libmp3lame',
        '-b:a', '192k',
        sampleMp3,
      ], { timeout: 15000 });

      const wavStat = fs.statSync(sampleWav);
      // 24000Hz * 1 channel * 2 bytes/sample = 48000 bytes/s (minus 44 byte WAV header)
      const durationSec = Math.max(0.5, Number((Math.max(0, wavStat.size - 44) / 48000).toFixed(1)));
      const newSample = {
        id: sampleId,
        fileName: Accounts.sanitizeText(String(body.fileName || `amostra_${Date.now()}.wav`), 80),
        wavFile: sampleWav,
        mp3File: sampleMp3,
        durationSec,
        bytes: wavStat.size,
        addedAt: Date.now(),
      };

      let nextSamples = Array.isArray(meta.samples) ? [...meta.samples] : [];
      if (mode === 'replace') {
        for (const old of nextSamples) {
          try { if (old.wavFile && fs.existsSync(old.wavFile)) fs.unlinkSync(old.wavFile); } catch {}
          try { if (old.mp3File && fs.existsSync(old.mp3File)) fs.unlinkSync(old.mp3File); } catch {}
        }
        nextSamples = [newSample];
      } else {
        nextSamples.push(newSample);
      }

      const mergedPaths = await rebuildMergedReferenceFromSamples(nextSamples);
      writeVoiceCloneMeta({
        ...meta,
        samples: nextSamples,
        customRefPath: mergedPaths.customRefPath,
        customRefMp3Path: mergedPaths.customRefMp3Path,
        elevenlabsVoiceId: '',
      });
      clearVoiceCache();
      const updatedMeta = readVoiceCloneMeta();
      const publicSamples = updatedMeta.samples.map((s) => ({
        id: s.id,
        fileName: s.fileName,
        durationSec: s.durationSec,
        bytes: s.bytes,
        addedAt: s.addedAt,
      }));
      return sendJson(res, 200, {
        ok: true,
        sampleCount: publicSamples.length,
        samples: publicSamples,
        referenceMp3Url: `/api/voice?action=reference_audio&v=${updatedMeta.updatedAt || Date.now()}`,
        message: `Amostra "${newSample.fileName}" (${durationSec}s) adicionada e combinada (${publicSamples.length} amostra(s) ativa(s)).`,
      });
    } catch (err) {
      return sendJson(res, 500, { error: `Falha ao extrair áudio da amostra: ${err?.message || 'Erro no ffmpeg'}` });
    } finally {
      try { fs.unlinkSync(tmpIn); } catch {}
    }
  }

  if (postAction === 'delete_sample' || postAction === 'clear_samples') {
    if (!currentUser || !isCreator) {
      return sendJson(res, 403, { error: `Apenas o Criador (${Accounts.CREATOR_NAME}) pode remover amostras de voz.` });
    }
    const meta = readVoiceCloneMeta();
    const currentSamples = Array.isArray(meta.samples) ? meta.samples : [];
    let nextSamples = [];
    for (const s of currentSamples) {
      const shouldRemove = postAction === 'clear_samples' || s.id === body.sampleId;
      if (shouldRemove) {
        try { if (s.wavFile && fs.existsSync(resolveSafeSamplePath(path.basename(s.wavFile)))) fs.unlinkSync(s.wavFile); } catch {}
        try { if (s.mp3File && fs.existsSync(resolveSafeSamplePath(path.basename(s.mp3File)))) fs.unlinkSync(s.mp3File); } catch {}
      } else {
        nextSamples.push(s);
      }
    }
    const mergedPaths = await rebuildMergedReferenceFromSamples(nextSamples);
    writeVoiceCloneMeta({
      ...meta,
      samples: nextSamples,
      customRefPath: mergedPaths.customRefPath,
      customRefMp3Path: mergedPaths.customRefMp3Path,
      elevenlabsVoiceId: '',
    });
    clearVoiceCache();
    const updatedMeta = readVoiceCloneMeta();
    return sendJson(res, 200, {
      ok: true,
      sampleCount: updatedMeta.samples.length,
      samples: updatedMeta.samples.map((s) => ({
        id: s.id, fileName: s.fileName, durationSec: s.durationSec, bytes: s.bytes, addedAt: s.addedAt,
      })),
      referenceMp3Url: `/api/voice?action=reference_audio&v=${updatedMeta.updatedAt || Date.now()}`,
      message: updatedMeta.samples.length ? 'Amostra removida e referência combinada atualizada.' : 'Amostras personalizadas limpas (voltou para amostra padrão).',
    });
  }

  if (postAction === 'clone_sync') {
    if (!currentUser || !isCreator) {
      return sendJson(res, 403, { error: `Apenas o Criador (${Accounts.CREATOR_NAME} · ${Accounts.CREATOR_EMAIL}) pode gerenciar a clonagem de voz.` });
    }
    const meta = readVoiceCloneMeta();
    if (body.hfSpaceUrl) {
      const checked = AiVault.isSafeExternalUrl(String(body.hfSpaceUrl));
      if (!checked.ok) return sendJson(res, 400, { error: checked.error });
      meta.hfSpaceUrl = checked.url;
    }
    if (body.fishReferenceId !== undefined) {
      meta.fishReferenceId = Accounts.sanitizeText(String(body.fishReferenceId || ''), 120);
    }
    clearVoiceCache();
    writeVoiceCloneMeta(meta);

    const vault = AiVault.readVault();
    const elKey = AiVault.resolveProviderKey('elevenlabs', vault).apiKey;
    let voiceId = meta.elevenlabsVoiceId;
    if (elKey && (!voiceId || body.forceReclone)) {
      const freshMeta = { ...meta, elevenlabsVoiceId: '' };
      writeVoiceCloneMeta(freshMeta);
      voiceId = await ensureElevenLabsClonedVoice(elKey);
    }
    const refreshedMeta = readVoiceCloneMeta();
    return sendJson(res, 200, {
      ok: true,
      elevenlabsVoiceId: voiceId || '',
      fishReferenceId: refreshedMeta.fishReferenceId || '',
      hfSpaceUrl: refreshedMeta.hfSpaceUrl,
      sampleCount: (refreshedMeta.samples || []).length,
      referenceMp3Url: `/api/voice?action=reference_audio&v=${refreshedMeta.updatedAt || Date.now()}`,
    });
  }

  const rawText = String(body.text || '').trim();
  const cleanText = VoiceCore.cleanTextForSpeech(rawText).slice(0, 1200);
  if (!cleanText) {
    return sendJson(res, 400, { error: 'Texto vazio para síntese de voz.' });
  }

  const preferredEngine = String(body.engine || 'auto').toLowerCase();
  const presetName = String(body.preset || 'nero_velvet_formal').toLowerCase();
  const emotionHint = String(body.emotion || '').toLowerCase();
  const voiceProfileId = String(body.voiceProfileId || presetName);
  const vault = AiVault.readVault();
  const meta = readVoiceCloneMeta();

  const cacheHash = crypto.createHash('sha1').update(`nero-v5::${meta.updatedAt || 'default'}::${voiceProfileId}::${emotionHint}::${preferredEngine}::${cleanText}`).digest('hex');
  try {
    fs.mkdirSync(VOICE_CACHE_DIR, { recursive: true });
    const metaCachePath = path.join(VOICE_CACHE_DIR, `${cacheHash}.json`);
    const cachedMeta = fs.existsSync(metaCachePath) ? JSON.parse(fs.readFileSync(metaCachePath, 'utf8')) : null;
    const mp3Cache = path.join(VOICE_CACHE_DIR, `${cacheHash}.mp3`);
    const wavCache = path.join(VOICE_CACHE_DIR, `${cacheHash}.wav`);
    if (cachedMeta && fs.existsSync(mp3Cache)) {
      return sendVoiceAudio(res, fs.readFileSync(mp3Cache), 'audio/mpeg', cachedMeta.engine, Boolean(cachedMeta.isClone), cachedMeta.fallbackReason || '');
    }
    if (cachedMeta && fs.existsSync(wavCache)) {
      return sendVoiceAudio(res, fs.readFileSync(wavCache), 'audio/wav', cachedMeta.engine, Boolean(cachedMeta.isClone), cachedMeta.fallbackReason || '');
    }
  } catch {}

  const lockEngineHint = String(body.stickyEngine || '').toLowerCase();
  let order = preferredEngine === 'elevenlabs'
    ? ['elevenlabs']
    : preferredEngine === 'fishaudio'
      ? ['fishaudio']
      : preferredEngine === 'huggingface-xtts'
        ? ['huggingface-xtts']
        : preferredEngine === 'gemini-tts'
          ? ['gemini-tts', 'edge-neural']
          : ['elevenlabs', 'fishaudio', 'huggingface-xtts', 'gemini-tts', 'edge-neural'];

  if (preferredEngine === 'auto') {
    const preferredSticky = lockEngineHint && order.includes(lockEngineHint)
      ? lockEngineHint
      : (lastHealthyHumanEngine && order.includes(lastHealthyHumanEngine) ? lastHealthyHumanEngine : '');
    if (preferredSticky) {
      // Keep consistent human timbre across chunks/messages while still allowing paid clones to run if configured.
      order = [preferredSticky, ...order.filter((e) => e !== preferredSticky)];
    }
    const active = order.filter((e) => !isEngineCoolingDown(e));
    const cooled = order.filter((e) => isEngineCoolingDown(e));
    order = [...active, ...cooled];
  }

  const cloneSkipReasons = [];
  for (const engineId of order) {
    if (preferredEngine === 'auto' && isEngineCoolingDown(engineId) && engineId !== 'edge-neural' && engineId !== 'gemini-tts') {
      cloneSkipReasons.push(`${engineId} em pausa rápida`);
      continue;
    }
    try {
      if (engineId === 'elevenlabs') {
        const access = AiVault.checkProviderAccessForUser(vault, currentUser, 'elevenlabs');
        if (!access.allowed || !access.apiKey) {
          cloneSkipReasons.push('ElevenLabs sem chave configurada');
          continue;
        }
        const out = await synthesizeWithElevenLabs(cleanText, access.apiKey);
        markEngineSuccess('elevenlabs');
        if (currentUser?.id) {
          AiVault.recordProviderUsage(vault, currentUser.id, 'elevenlabs', Math.max(10, cleanText.length));
          AiVault.writeVault(vault);
        }
        try {
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.${out.ext}`), out.buffer);
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.json`), JSON.stringify({ engine: out.engine, isClone: true, fallbackReason: '' }));
        } catch {}
        return sendVoiceAudio(res, out.buffer, out.mime, out.engine, true, '');
      }

      if (engineId === 'fishaudio') {
        const access = AiVault.checkProviderAccessForUser(vault, currentUser, 'fishaudio');
        if (!access.allowed || !access.apiKey) {
          cloneSkipReasons.push('Fish Audio sem chave configurada');
          continue;
        }
        const out = await synthesizeWithFishAudio(cleanText, access.apiKey, access.policy);
        markEngineSuccess('fishaudio');
        if (currentUser?.id) {
          AiVault.recordProviderUsage(vault, currentUser.id, 'fishaudio', Math.max(10, cleanText.length));
          AiVault.writeVault(vault);
        }
        try {
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.${out.ext}`), out.buffer);
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.json`), JSON.stringify({ engine: out.engine, isClone: true, fallbackReason: '' }));
        } catch {}
        return sendVoiceAudio(res, out.buffer, out.mime, out.engine, true, '');
      }

      if (engineId === 'huggingface-xtts') {
        const policy = AiVault.getEffectiveProviderPolicy('huggingface_tts', vault);
        if (policy.enabled === false && !isCreator) {
          cloneSkipReasons.push('XTTS gratuito desativado');
          continue;
        }
        const hfKey = AiVault.resolveProviderKey('huggingface_tts', vault).apiKey || AiVault.resolveProviderKey('huggingface', vault).apiKey || '';
        const out = await synthesizeWithFreeCloningSpaces(cleanText, hfKey, policy.customBaseUrl || meta.hfSpaceUrl);
        markEngineSuccess('huggingface-xtts');
        if (currentUser?.id) {
          AiVault.recordProviderUsage(vault, currentUser.id, 'huggingface_tts', Math.max(10, cleanText.length));
          AiVault.writeVault(vault);
        }
        try {
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.${out.ext}`), out.buffer);
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.json`), JSON.stringify({ engine: out.engine, isClone: true, fallbackReason: '' }));
        } catch {}
        return sendVoiceAudio(res, out.buffer, out.mime, out.engine, true, '');
      }

      if (engineId === 'gemini-tts') {
        if (!ttsAi) continue;
        let out;
        const synthOpts = {
          voiceProfile: voiceProfileId,
          emotion: emotionHint,
          stylePrompt: body.stylePrompt,
          baseVoice: body.baseVoice,
        };
        try {
          out = await synthesizeWithGeminiTts(cleanText, presetName, synthOpts);
        } catch (firstErr) {
          await new Promise((r) => setTimeout(r, 180));
          out = await synthesizeWithGeminiTts(cleanText, presetName, synthOpts);
        }
        markEngineSuccess('gemini-tts');
        const reason = cloneSkipReasons.join('; ') || 'Motores de clonagem ocupados; fallback Gemini 3.8 TTS ativo.';
        try {
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.${out.ext}`), out.buffer);
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.json`), JSON.stringify({ engine: out.engine, isClone: false, fallbackReason: reason }));
        } catch {}
        return sendVoiceAudio(res, out.buffer, out.mime, out.engine, false, reason);
      }

      if (engineId === 'edge-neural') {
        let out;
        try {
          out = await synthesizeWithEdgeNeuralFemale(cleanText, presetName);
        } catch (firstErr) {
          await new Promise((r) => setTimeout(r, 160));
          out = await synthesizeWithEdgeNeuralFemale(cleanText, presetName);
        }
        markEngineSuccess('edge-neural');
        const reason = cloneSkipReasons.join('; ') || 'Motores de clonagem ocupados; fallback Edge PT-BR ativo.';
        try {
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.${out.ext}`), out.buffer);
          fs.writeFileSync(path.join(VOICE_CACHE_DIR, `${cacheHash}.json`), JSON.stringify({ engine: out.engine, isClone: false, fallbackReason: reason }));
        } catch {}
        return sendVoiceAudio(res, out.buffer, out.mime, out.engine, false, reason);
      }
    } catch (err) {
      markEngineFailure(engineId);
      cloneSkipReasons.push(err?.message || engineId);
    }
  }

  return sendJson(res, 200, {
    ok: false,
    isClone: false,
    fallback: 'browser-prosody',
    referenceMp3Url: PUBLIC_REF_MP3_URL,
    message: cloneSkipReasons.length
      ? `Fallback local: ${cloneSkipReasons[cloneSkipReasons.length - 1]}`
      : 'Motores externos indisponíveis no momento; usando voz local do dispositivo.',
  });
};
