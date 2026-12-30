(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusVoiceCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULT_VOICE_CONFIG = {
    preset: 'nero_velvet_formal',
    voiceStyleMode: 'current',
    voiceEngine: 'auto',
    voiceURI: '',
    voiceLocked: true,
    lockedEngine: 'gemini-3.8-flash-tts',
    rate: 0.94,
    pitch: 1.03,
    volume: 0.96,
  };

  // Perfis vocais 100% originais calibrados para pt-BR neural natural (zero clonagem não autorizada)
  const VOICE_PRESETS = {
    nero_velvet_formal: {
      id: 'nero_velvet_formal',
      label: 'NERO · Formal & Envolvente (pt-BR)',
      desc: 'Timbre feminino original em pt-BR: dicção elegante e formal, pausas suaves, calor e toque sutil de sedução.',
      baseVoice: 'Kore',
      stylePrompt: 'Voz feminina brasileira adulta original, timbre aveludado e limpo, dicção formal e elegante, ritmo cadenciado com pausas naturais e um toque sutil de sedução e confiança tranquila.',
      rate: 0.94,
      pitch: 1.03,
      volume: 0.96,
    },
    reze_suave: {
      id: 'reze_suave',
      label: 'Suave & Envolvente (pt-BR · Legacy)',
      desc: 'Alias compatível da voz original suave, formal e expressiva em pt-BR.',
      baseVoice: 'Kore',
      stylePrompt: 'Voz feminina brasileira original, timbre suave e caloroso, dicção formal e sedutora na medida certa.',
      rate: 0.93,
      pitch: 1.04,
      volume: 0.96,
    },
    clara_conversa: {
      id: 'clara_conversa',
      label: 'Conversacional Clara (pt-BR)',
      desc: 'Ritmo levemente mais ágil mantendo suavidade e dicção nítida.',
      baseVoice: 'Zephyr',
      stylePrompt: 'Voz feminina brasileira natural, clara, amigável e ágil para conversas do dia a dia.',
      rate: 0.98,
      pitch: 1.02,
      volume: 0.95,
    },
    narracao_calma: {
      id: 'narracao_calma',
      label: 'Leitura Pausada (pt-BR)',
      desc: 'Cadência pausada e relaxante para respostas longas e estudos.',
      baseVoice: 'Kore',
      stylePrompt: 'Voz feminina brasileira serena, pausada, acolhedora e precisa para leituras e explicações longas.',
      rate: 0.89,
      pitch: 1.0,
      volume: 0.92,
    },
  };

  // Catálogo original de vozes expressivas por arquétipo para personagens do KlyraTalk
  const CHARACTER_VOICE_CATALOG = [
    {
      id: 'velvet_formal',
      label: 'Elegante & Sedutora',
      archetype: 'formal_mysterious',
      gender: 'female',
      baseVoice: 'Kore',
      desc: 'Timbre aveludado, confiante, dicção refinada e cadência envolvente.',
      stylePrompt: 'Voz feminina brasileira original, refinada, calma, formal com leve toque sedutor e confiante.',
      cueHints: ['elegante', 'formal', 'mistério', 'sedu', 'bomb', 'noite', 'vestido escuro', 'gargantilha', 'roxo', 'preto'],
    },
    {
      id: 'determinada_brilhante',
      label: 'Determinada & Firme',
      archetype: 'heroic_confident',
      gender: 'female',
      baseVoice: 'Zephyr',
      desc: 'Energia forte, corajosa e expressiva — ideal para guerreiras e protagonistas.',
      stylePrompt: 'Voz feminina brasileira jovem-adulta original, firme, confiante, cheia de determinação e clareza.',
      cueHints: ['sakura', 'rosa', 'pink', 'ninja', 'kunoichi', 'luta', 'vermelho', 'testa', 'emblema circular', 'luva', 'curto'],
    },
    {
      id: 'doce_serena',
      label: 'Doce & Delicada',
      archetype: 'gentle_shy',
      gender: 'female',
      baseVoice: 'Kore',
      desc: 'Tom gentil, macio, tímido e acolhedor com respirações suaves.',
      stylePrompt: 'Voz feminina brasileira original, doce, suave, delicada e levemente tímida, com pausas gentis.',
      cueHints: ['hinata', 'azul escuro', 'lilás', 'lavanda', 'cabelo longo', 'gentil', 'tímida', 'clã', 'jaqueta clara', 'pérola'],
    },
    {
      id: 'inteligente_intensa',
      label: 'Focada & Estratégica',
      archetype: 'smart_sharp',
      gender: 'female',
      baseVoice: 'Zephyr',
      desc: 'Articulada, segura, tom jovem-sereno com presença marcante.',
      stylePrompt: 'Voz feminina brasileira original, inteligente, precisa, levemente intensa e decidida.',
      cueHints: ['sarada', 'óculos', 'vermelho e preto', 'uchiha', 'leque', 'cabelo preto curto', 'estratégia', 'líder', 'séria'],
    },
    {
      id: 'brincalhona_alegre',
      label: 'Brincalhona & Vibrante',
      archetype: 'playful_bright',
      gender: 'female',
      baseVoice: 'Zephyr',
      desc: 'Espontânea, travessa, sorridente e cheia de ritmo.',
      stylePrompt: 'Voz feminina brasileira original, animada, brincalhona, calorosa e muito expressiva.',
      cueHints: ['alegre', 'sorriso', 'orelhas', 'colorid', 'amarelo', 'laranja', 'energia', 'divertida', 'pop', 'festa'],
    },
    {
      id: 'sombra_misteriosa',
      label: 'Sombria & Magnética',
      archetype: 'dark_cool',
      gender: 'female',
      baseVoice: 'Kore',
      desc: 'Grave suave, controlada, calma e intrigante.',
      stylePrompt: 'Voz feminina brasileira original, mais grave e aveludada, misteriosa, calma e magnética.',
      cueHints: ['capa', 'sombra', 'gótica', 'vila', 'vampira', 'prata', 'branco', 'fria', 'silenciosa', 'espada'],
    },
    {
      id: 'heroi_energico',
      label: 'Enérgico & Carismático',
      archetype: 'male_energetic',
      gender: 'male',
      baseVoice: 'Puck',
      desc: 'Voz masculina jovem, ágil, expressiva e envolvente.',
      stylePrompt: 'Voz masculina brasileira original, jovem, dinâmica, carismática e expressiva.',
      cueHints: ['masculino', 'rapaz', 'herói', 'shonen', 'espadachim', 'atleta', 'amigos', 'aventura'],
    },
    {
      id: 'kuro_sereno',
      label: 'Grave & Sereno',
      archetype: 'male_calm',
      gender: 'male',
      baseVoice: 'Charon',
      desc: 'Voz masculina profunda, calma, protetora e marcante.',
      stylePrompt: 'Voz masculina brasileira original, profunda, calma, confiante e muito natural.',
      cueHints: ['homem', 'mentor', 'terno', 'detetive', 'sério', 'protetor', 'cavaleiro', 'barba'],
    },
  ];

  const EMOTION_STYLE_MAP = {
    neutro: 'mantenha um tom natural, fluido e consistente',
    chocado: 'com surpresa súbita e respiração curta, mantendo exatamente a mesma identidade vocal',
    animado: 'mais vibrante, rápido e sorridente, mantendo exatamente a mesma identidade vocal',
    excitado: 'intenso, ofegante e acelerado pela emoção do momento, mantendo exatamente a mesma identidade vocal',
    sussurro: 'suave e próximo em tom baixo quase sussurrado, mantendo exatamente a mesma identidade vocal',
    carinhoso: 'doce, acolhedor e caloroso com pausas afetuosas, mantendo exatamente a mesma identidade vocal',
    tenso: 'contido, firme e alerta, com tensão dramática natural, mantendo exatamente a mesma identidade vocal',
    brincalhao: 'leve, irônico e provocante com leve sorriso na voz, mantendo exatamente a mesma identidade vocal',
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

  function detectEmotionCue(rawText) {
    const t = String(rawText || '').toLowerCase();
    if (!t.trim()) return 'neutro';
    if (/(sussurr|baixinho|no seu ouvido|bem perto|\*sussurr)/i.test(t)) return 'sussurro';
    if (/(chocado|chocada|impossível|não acredito|como assim|o qu[êe]\?!|nossa!|espera\?!|\*engol|\*arregal)/i.test(t)) return 'chocado';
    if (/(ofegant|gem|arrepi|excit|intenso|intensa|calor|desejo|beij|seduz|provoc|\*morde|\*respira fundo)/i.test(t)) return 'excitado';
    if (/(carinh|abraç|fofo|fofa|amor|querid|saudad|ternur|doce|\*sorri suav|\*acarici)/i.test(t)) return 'carinhoso';
    if (/(brinc|rir|risad|haha|kkk|provoca|travess|irônic|\*pisca|\*ri )/i.test(t)) return 'brincalhao';
    if (/(cuidado|perigo|rápido|silêncio|inimig|alerta|tenso|tensa|medo|sério)/i.test(t)) return 'tenso';
    if (/(incrível|eba|maravil|uau|amei|adorei|animad|vamos!|yay|conseguimos)/i.test(t)) return 'animado';
    return 'neutro';
  }

  function getCharacterVoiceProfile(voiceId) {
    const id = String(voiceId || '').trim();
    const found = CHARACTER_VOICE_CATALOG.find((v) => v.id === id);
    if (found) return found;
    const preset = VOICE_PRESETS[id];
    if (preset) {
      return {
        id: preset.id,
        label: preset.label,
        archetype: 'custom_preset',
        gender: 'female',
        baseVoice: preset.baseVoice || 'Kore',
        desc: preset.desc,
        stylePrompt: preset.stylePrompt,
        cueHints: [],
      };
    }
    return CHARACTER_VOICE_CATALOG[0];
  }

  function buildSpeechDirection(profileOrId, rawText, explicitEmotion = '') {
    const profile = (profileOrId && typeof profileOrId === 'object' && profileOrId.baseVoice)
      ? profileOrId
      : getCharacterVoiceProfile(profileOrId);
    const emotion = EMOTION_STYLE_MAP[explicitEmotion] ? explicitEmotion : detectEmotionCue(rawText);
    const emotionNote = EMOTION_STYLE_MAP[emotion] || EMOTION_STYLE_MAP.neutro;
    return {
      voiceId: profile.id,
      baseVoice: profile.baseVoice || 'Kore',
      emotion,
      style: `${profile.stylePrompt} Emoção atual da frase: ${emotionNote}.`,
    };
  }

  function matchVoiceByVisualCues(rawText = '') {
    const text = String(rawText || '').toLowerCase();
    if (!text.trim()) {
      return { voiceProfile: CHARACTER_VOICE_CATALOG[0], confidence: 0.4, matchedHints: [] };
    }
    let best = CHARACTER_VOICE_CATALOG[0];
    let bestScore = -1;
    let bestHints = [];
    for (const entry of CHARACTER_VOICE_CATALOG) {
      const hits = [];
      let score = 0;
      for (const hint of entry.cueHints || []) {
        if (text.includes(hint.toLowerCase())) {
          hits.push(hint);
          score += hint.length >= 6 ? 3 : 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = entry;
        bestHints = hits;
      }
    }
    return {
      voiceProfile: best,
      confidence: bestScore > 0 ? Math.min(0.95, 0.55 + bestScore * 0.08) : 0.45,
      matchedHints: bestHints,
    };
  }

  function buildCustomVoiceRecord(input = {}, authUser = null) {
    const cleanText = (val, max) => String(val || '').replace(/[<>]/g, '').trim().slice(0, max);
    const ownerUid = cleanText(authUser?.id || authUser?.uid || '', 120);
    const ownerDisplayName = cleanText(authUser?.displayName || authUser?.name || '', 80);
    const ownerHandle = cleanText(authUser?.handle || authUser?.username || '', 48);
    if (!ownerUid) {
      throw new Error('Autenticação real obrigatória para salvar uma voz no perfil do criador.');
    }
    const provider = input.provider === 'elevenlabs' ? 'elevenlabs' : 'gemini_voice_design';
    const label = cleanText(input.label, 64);
    if (!label) {
      throw new Error('Informe um nome para a voz.');
    }
    const allowedBaseVoices = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'];
    const baseVoice = allowedBaseVoices.includes(input.baseVoice) ? input.baseVoice : 'Kore';
    const stylePrompt = cleanText(input.stylePrompt, 500);
    if (provider === 'gemini_voice_design' && stylePrompt.length < 10) {
      throw new Error('Descreva o estilo da voz (mínimo 10 caracteres).');
    }
    const requiresConsent = Boolean(input.hasUploadedSample);
    const consentAccepted = Boolean(input.consentAccepted);
    if (requiresConsent && !consentAccepted) {
      throw new Error('Confirme a autorização e titularidade da amostra de voz antes de continuar.');
    }
    const now = Date.now();
    return {
      id: cleanText(input.id || `cv_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`, 64),
      label,
      provider,
      baseVoice,
      externalVoiceId: cleanText(input.externalVoiceId || '', 120),
      stylePrompt: stylePrompt || 'Voz original personalizada em pt-BR.',
      settings: {
        rate: Math.max(0.75, Math.min(1.25, Number(input.rate) || 0.96)),
        pitch: Math.max(0.85, Math.min(1.2, Number(input.pitch) || 1.0)),
        stability: Math.max(0.1, Math.min(1.0, Number(input.stability) || 0.5)),
        similarity: Math.max(0.1, Math.min(1.0, Number(input.similarity) || 0.78)),
      },
      ownerUid,
      ownerDisplayName: ownerDisplayName || ownerHandle || 'Criador',
      ownerHandle: ownerHandle || '',
      hasUploadedSample: requiresConsent,
      consentAccepted,
      consentAcceptedAt: consentAccepted ? now : 0,
      createdAt: Number(input.createdAt) || now,
      updatedAt: now,
    };
  }

  return {
    DEFAULT_VOICE_CONFIG,
    VOICE_PRESETS,
    CHARACTER_VOICE_CATALOG,
    EMOTION_STYLE_MAP,
    FEMALE_VOICE_HINTS,
    MALE_VOICE_HINTS,
    normalizeVoiceConfig,
    scoreVoiceCandidate,
    selectPreferredFemaleVoice,
    cleanTextForSpeech,
    prepareSpeechChunks,
    classifyVoiceEngineResponse,
    detectEmotionCue,
    getCharacterVoiceProfile,
    buildSpeechDirection,
    matchVoiceByVisualCues,
    buildCustomVoiceRecord,
  };
}));
