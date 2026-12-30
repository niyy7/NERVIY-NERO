(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusVoiceCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULT_VOICE_CONFIG = {
    preset: 'reze_suave',
    voiceStyleMode: 'current',
    voiceEngine: 'auto',
    voiceURI: '',
    voiceLocked: false,
    lockedEngine: '',
    rate: 0.92,
    pitch: 1.06,
    volume: 0.96,
  };

  // Perfis vocais calibrados para pt-BR feminino natural, inspirados na referência Reze (suave, acolhedor, expressivo e cativante)
  const VOICE_PRESETS = {
    reze_suave: {
      id: 'reze_suave',
      label: 'Voz Clonada (Ref. Vídeo · pt-BR)',
      desc: 'Timbre feminino clonado do vídeo (suave, caloroso, expressivo e natural, sem voz padrão Google).',
      rate: 0.92,
      pitch: 1.06,
      volume: 0.96,
    },
    clara_conversa: {
      id: 'clara_conversa',
      label: 'Conversacional Clara (pt-BR)',
      desc: 'Ritmo levemente mais ágil mantendo suavidade e dicção nítida.',
      rate: 0.96,
      pitch: 1.04,
      volume: 0.95,
    },
    narracao_calma: {
      id: 'narracao_calma',
      label: 'Leitura Pausada (pt-BR)',
      desc: 'Cadência pausada e relaxante para respostas longas e estudos.',
      rate: 0.88,
      pitch: 1.02,
      volume: 0.92,
    },
  };

  const FEMALE_VOICE_HINTS = [
    'francisca',
    'thalita',
    'maria',
    'luciana',
    'fernanda',
    'camila',
    'vitoria',
    'vitória',
    'leticia',
    'letícia',
    'raquel',
    'heloisa',
    'heloísa',
    'elza',
    'giovanna',
    'leila',
    'manuela',
    'yara',
    'brenda',
    'ana',
    'juliana',
    'mariana',
    'beatriz',
    'sofia',
    'female',
    'feminina',
    'mulher',
    'woman',
  ];

  const MALE_VOICE_HINTS = [
    'daniel',
    'antonio',
    'antônio',
    'felipe',
    'ricardo',
    'thiago',
    'tiago',
    'fabio',
    'fábio',
    'humberto',
    'nicolau',
    'paulo',
    'jorge',
    'cristiano',
    'donato',
    'duarte',
    'valerio',
    'valério',
    'julio',
    'júlio',
    'male',
    'masculin',
    'homem',
  ];

  function normalizeVoiceConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const presetKey = VOICE_PRESETS[src.preset] ? src.preset : DEFAULT_VOICE_CONFIG.preset;
    const presetDefaults = VOICE_PRESETS[presetKey];
    const validEngines = ['auto', 'elevenlabs', 'fishaudio', 'huggingface-xtts', 'gemini-tts', 'local'];
    const voiceEngine = validEngines.includes(src.voiceEngine) ? src.voiceEngine : 'auto';
    const voiceStyleMode = src.voiceStyleMode === 'cloned' ? 'cloned' : 'current';
    const clamp = (v, min, max, fallback) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n * 100) / 100)) : fallback;
    };
    const validLockedEngines = ['', 'auto', 'elevenlabs', 'fishaudio', 'huggingface-xtts', 'chatterbox-cloning', 'hasan-xtts-v2', 'gemini-tts', 'gemini-3.8-flash-tts', 'edge-neural-ptbr', 'local'];
    const rawLockedEngine = typeof src.lockedEngine === 'string' ? src.lockedEngine.trim().toLowerCase().slice(0, 48) : '';
    const lockedEngine = validLockedEngines.includes(rawLockedEngine) ? rawLockedEngine : '';
    const voiceURI = typeof src.voiceURI === 'string' ? src.voiceURI.slice(0, 220) : '';
    const voiceLocked = src.voiceLocked !== undefined ? Boolean(src.voiceLocked) : Boolean(voiceURI || lockedEngine);
    return {
      preset: presetKey,
      voiceStyleMode,
      voiceEngine,
      voiceURI,
      voiceLocked,
      lockedEngine,
      rate: clamp(src.rate, 0.72, 1.25, presetDefaults.rate),
      pitch: clamp(src.pitch, 0.82, 1.25, presetDefaults.pitch),
      volume: clamp(src.volume, 0.1, 1.0, presetDefaults.volume),
    };
  }

  function scoreVoiceCandidate(voice, preferredVoiceURI = '') {
    if (!voice || typeof voice !== 'object') return -999;
    const name = String(voice.name || '');
    const uri = String(voice.voiceURI || voice.name || '');
    const lang = String(voice.lang || '').toLowerCase().replace('_', '-');
    const lower = name.toLowerCase();

    let score = 0;

    if (preferredVoiceURI && (uri === preferredVoiceURI || name === preferredVoiceURI)) {
      score += 500;
    }

    if (lang === 'pt-br' || lang.startsWith('pt-br')) {
      score += 140;
    } else if (lang.startsWith('pt')) {
      score += 55;
    } else {
      score -= 220;
    }

    const isFemaleHint = FEMALE_VOICE_HINTS.some((h) => lower.includes(h));
    const isMaleHint = MALE_VOICE_HINTS.some((h) => new RegExp(`\\b${h}\\b`, 'i').test(lower) || lower.includes(h));

    if (isFemaleHint) score += 120;
    if (isMaleHint && !isFemaleHint) score -= 180;

    if (/(natural|neural|online|microsoft|studio)/i.test(lower)) {
      score += 45;
    }
    // Avoid generic robotic Google standard TTS unless explicitly selected by user
    if (/\bgoogle\b/i.test(lower) && !preferredVoiceURI) {
      score -= 95;
    }
    if (/espeak|mbrola/i.test(lower)) {
      score -= 85;
    }
    if (voice.localService === false && lang.startsWith('pt-br') && !/\bgoogle\b/i.test(lower)) {
      score += 20;
    }

    return score;
  }

  function selectPreferredFemaleVoice(voices, preferredVoiceURI = '') {
    const list = Array.isArray(voices) ? voices.filter(Boolean) : [];
    if (list.length === 0) {
      return {
        voice: null,
        candidates: [],
        hasPtBrFemale: false,
        isFallbackDefault: true,
        reason: 'Nenhuma voz instalada exposta pelo navegador.',
      };
    }

    const scored = list
      .map((voice) => ({
        voice,
        score: scoreVoiceCandidate(voice, preferredVoiceURI),
        lang: String(voice.lang || ''),
        name: String(voice.name || ''),
        voiceURI: String(voice.voiceURI || voice.name || ''),
      }))
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    const bestLang = best.lang.toLowerCase().replace('_', '-');
    const bestLower = best.name.toLowerCase();
    const isFemale = FEMALE_VOICE_HINTS.some((h) => bestLower.includes(h));
    const isMale = MALE_VOICE_HINTS.some((h) => bestLower.includes(h));
    const hasPtBrFemale = bestLang.startsWith('pt-br') && !isMale && (isFemale || best.score >= 140);

    const ptCandidates = scored.filter((item) => {
      const l = item.lang.toLowerCase().replace('_', '-');
      return l.startsWith('pt');
    });

    return {
      voice: best.voice,
      candidates: (ptCandidates.length > 0 ? ptCandidates : scored).slice(0, 12),
      hasPtBrFemale,
      isFallbackDefault: !bestLang.startsWith('pt'),
      reason: hasPtBrFemale
        ? `Voz feminina pt-BR selecionada: ${best.name}`
        : (bestLang.startsWith('pt')
          ? `Voz em português selecionada: ${best.name} (ajuste fino feminino aplicado via prosódia).`
          : `Nenhuma voz pt-BR encontrada no navegador; usando fallback do sistema (${best.name || 'padrão'}).`),
    };
  }

  function cleanTextForSpeech(rawText) {
    let text = String(rawText || '');
    if (!text.trim()) return '';

    // Remove raciocínio interno (<thought>...</thought>) para leitura fluida apenas da resposta final
    text = text.replace(/<thought>[\s\S]*?<\/thought>/gi, ' ');

    // Substitui blocos de código extensos por menção natural
    text = text.replace(/```[\s\S]*?```/g, ' Bloco de código disponível na tela. ');

    // Links markdown [texto](url) -> texto
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gi, '$1');

    // URLs soltas -> menção natural
    text = text.replace(/https?:\/\/[^\s)]+/gi, ' link disponível na tela ');

    // Limpa formatação markdown e separadores de tabela
    text = text
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*[-*•]+\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/\|+/g, ', ')
      .replace(/[*_~>]/g, '')
      .replace(/[✦◈◫⌘☻★◎⬡⊞☼⌖◉▣❖◇✓▤⚙☰ⓘ▲⚡●■▶✔✕]/g, ' ');

    // Normaliza quebras de linha em pausas naturais
    text = text
      .replace(/\n{2,}/g, '. ')
      .replace(/\n+/g, ', ')
      .replace(/\s+([,.;!?])/g, '$1')
      .replace(/([,.;!?]){2,}/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();

    return text;
  }

  function prepareSpeechChunks(rawText, maxChunkLen = 200, maxChunks = 240, firstChunkMaxLen = 0) {
    const cleaned = cleanTextForSpeech(rawText);
    if (!cleaned) return [];

    // Divide primeiro em frases preservando pontuação final para pausas orgânicas
    const sentences = cleaned.match(/[^.!?]+[.!?]*\s*/g) || [cleaned];
    const chunks = [];
    let current = '';
    const getMaxLen = () => (chunks.length === 0 && firstChunkMaxLen > 0 ? firstChunkMaxLen : maxChunkLen);

    const pushChunk = (val) => {
      const trimmed = val.trim();
      if (trimmed && chunks.length < maxChunks) {
        chunks.push(trimmed);
      }
    };

    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;
      const limit = getMaxLen();

      if ((current ? `${current} ${sentence}` : sentence).length <= limit) {
        current = current ? `${current} ${sentence}` : sentence;
        continue;
      }

      if (current) {
        pushChunk(current);
        current = '';
      }

      const activeLimit = getMaxLen();
      if (sentence.length <= activeLimit) {
        current = sentence;
      } else {
        // Quebra frases longas preferencialmente por vírgula ou ponto e vírgula
        const subParts = sentence.split(/(?<=[,;:])\s+/);
        let subCurrent = '';
        for (const part of subParts) {
          const partLimit = getMaxLen();
          if (part.length > partLimit) {
            if (subCurrent) {
              pushChunk(subCurrent);
              subCurrent = '';
            }
            const words = part.split(/\s+/);
            let wordBuf = '';
            for (const w of words) {
              const wLimit = getMaxLen();
              if ((wordBuf ? `${wordBuf} ${w}` : w).length <= wLimit) {
                wordBuf = wordBuf ? `${wordBuf} ${w}` : w;
              } else {
                pushChunk(wordBuf);
                wordBuf = w;
              }
            }
            if (wordBuf) subCurrent = wordBuf;
          } else if ((subCurrent ? `${subCurrent} ${part}` : part).length <= partLimit) {
            subCurrent = subCurrent ? `${subCurrent} ${part}` : part;
          } else {
            pushChunk(subCurrent);
            subCurrent = part;
          }
        }
        if (subCurrent) current = subCurrent;
      }
      if (chunks.length >= maxChunks) break;
    }

    if (current && chunks.length < maxChunks) {
      pushChunk(current);
    }

    return chunks;
  }

  function classifyVoiceEngineResponse(engineName, fallbackReason = '') {
    const raw = String(engineName || '').trim().toLowerCase();
    const isClone = raw === 'elevenlabs'
      || raw === 'fishaudio'
      || raw === 'chatterbox-cloning'
      || raw === 'hasan-xtts-v2';

    const labels = {
      elevenlabs: 'Clone Real · ElevenLabs IVC',
      fishaudio: 'Clone Real · Fish Audio s3-pro',
      'chatterbox-cloning': 'Clone Real · Chatterbox Multilingual',
      'hasan-xtts-v2': 'Clone Real · XTTS-v2',
      'gemini-3.8-flash-tts': 'Fallback Neural · Gemini 3.8 TTS (não é clone)',
      'edge-neural-ptbr': 'Fallback Neural · Edge PT-BR (não é clone)',
      local: 'Fallback Local · Dispositivo (não é clone)',
    };

    const cleanReason = String(fallbackReason || '').trim();
    const badgeLabel = labels[raw] || (isClone ? `Clone Real · ${raw}` : 'Fallback Neural (não é clone)');
    const statusNote = isClone
      ? `${badgeLabel} ativo usando suas amostras de voz.`
      : `${badgeLabel}.${cleanReason ? ` Motivo: ${cleanReason}` : ' Para clonagem idêntica da sua voz, configure ElevenLabs ou Fish Audio ou tente novamente mais tarde.'}`;

    return { engine: raw || 'unknown', isClone, badgeLabel, statusNote };
  }

  return {
    DEFAULT_VOICE_CONFIG,
    VOICE_PRESETS,
    FEMALE_VOICE_HINTS,
    MALE_VOICE_HINTS,
    normalizeVoiceConfig,
    scoreVoiceCandidate,
    selectPreferredFemaleVoice,
    cleanTextForSpeech,
    prepareSpeechChunks,
    classifyVoiceEngineResponse,
  };
}));
