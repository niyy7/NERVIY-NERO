const test = require('node:test');
const assert = require('node:assert/strict');
const VoiceCore = require('./voiceCore');

test('selectPreferredFemaleVoice prioritizes natural pt-BR female voice over male and non-pt voices', () => {
  const voices = [
    { name: 'English US Male', lang: 'en-US', voiceURI: 'en-us-male', localService: true },
    { name: 'Microsoft Daniel - Portuguese (Brazil)', lang: 'pt-BR', voiceURI: 'ms-daniel', localService: true },
    { name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR', voiceURI: 'ms-francisca', localService: false },
    { name: 'Google português do Brasil', lang: 'pt-BR', voiceURI: 'google-ptbr', localService: false },
  ];

  const picked = VoiceCore.selectPreferredFemaleVoice(voices);
  assert.ok(picked.voice);
  assert.equal(picked.hasPtBrFemale, true);
  assert.equal(picked.isFallbackDefault, false);
  assert.equal(picked.voice.voiceURI, 'ms-francisca');
  assert.ok(picked.candidates.length >= 2);
});

test('selectPreferredFemaleVoice honors explicit user voiceURI selection', () => {
  const voices = [
    { name: 'Microsoft Francisca Online (Natural)', lang: 'pt-BR', voiceURI: 'ms-francisca', localService: false },
    { name: 'Google português do Brasil', lang: 'pt-BR', voiceURI: 'google-ptbr', localService: false },
  ];

  const picked = VoiceCore.selectPreferredFemaleVoice(voices, 'google-ptbr');
  assert.equal(picked.voice.voiceURI, 'google-ptbr');
});

test('prepareSpeechChunks removes thought blocks, markdown, URLs and splits naturally without truncating mid-word', () => {
  const input = [
    '<thought>Analise interna confidencial de codigo</thought>',
    '## Resumo da Solução',
    'Olá! Configurei o módulo com segurança em [Documentação](https://example.com/docs).',
    '```lua\nlocal x = 10\nprint(x)\n```',
    'Além disso, você pode testar a resposta com calma, verificando cada etapa importante do sistema antes de confirmar o envio final para os jogadores.',
  ].join('\n\n');

  const chunks = VoiceCore.prepareSpeechChunks(input, 95, 10);
  assert.ok(chunks.length >= 2);
  const joined = chunks.join(' ');
  assert.equal(joined.includes('<thought>'), false);
  assert.equal(joined.includes('Analise interna'), false);
  assert.equal(joined.includes('https://'), false);
  assert.ok(joined.includes('Bloco de código disponível na tela.'));
  assert.ok(joined.includes('Documentação'));
  for (const c of chunks) {
    assert.ok(c.length <= 95, `Chunk exceeded limit: ${c.length}`);
  }
});

test('normalizeVoiceConfig clamps rate, pitch, volume safely around Reze-calibrated defaults', () => {
  const cfg = VoiceCore.normalizeVoiceConfig({ preset: 'reze_suave', rate: 3.5, pitch: 0.2, volume: 5 });
  assert.equal(cfg.preset, 'reze_suave');
  assert.equal(cfg.rate, 1.25);
  assert.equal(cfg.pitch, 0.82);
  assert.equal(cfg.volume, 1);

  const defaults = VoiceCore.normalizeVoiceConfig(null);
  assert.equal(defaults.rate, 0.94);
  assert.equal(defaults.pitch, 1.03);
  assert.equal(defaults.volume, 0.96);

  const geminiCfg = VoiceCore.normalizeVoiceConfig({ voiceEngine: 'gemini-tts' });
  assert.equal(geminiCfg.voiceEngine, 'gemini-tts');
  assert.equal(geminiCfg.voiceStyleMode, 'current');

  const clonedCfg = VoiceCore.normalizeVoiceConfig({ voiceStyleMode: 'cloned' });
  assert.equal(clonedCfg.voiceStyleMode, 'cloned');

  const invalidModeCfg = VoiceCore.normalizeVoiceConfig({ voiceStyleMode: 'unknown_mode' });
  assert.equal(invalidModeCfg.voiceStyleMode, 'current');
});

test('classifyVoiceEngineResponse distinguishes real voice cloning from neural/local fallbacks honestly', () => {
  const realEl = VoiceCore.classifyVoiceEngineResponse('elevenlabs');
  assert.equal(realEl.isClone, true);
  assert.match(realEl.badgeLabel, /Clone Real/i);

  const realXtts = VoiceCore.classifyVoiceEngineResponse('chatterbox-cloning');
  assert.equal(realXtts.isClone, true);

  const fbGemini = VoiceCore.classifyVoiceEngineResponse('gemini-3.8-flash-tts', 'ElevenLabs sem chave configurada');
  assert.equal(fbGemini.isClone, false);
  assert.match(fbGemini.badgeLabel, /Fallback/i);
  assert.match(fbGemini.statusNote, /ElevenLabs sem chave configurada/i);

  const fbLocal = VoiceCore.classifyVoiceEngineResponse('local');
  assert.equal(fbLocal.isClone, false);
  assert.match(fbLocal.badgeLabel, /Fallback Local/i);
});

test('normalizeVoiceConfig preserves voiceLocked and lockedEngine for strict voice locking', () => {
  const locked = VoiceCore.normalizeVoiceConfig({
    voiceURI: 'ms-francisca',
    voiceEngine: 'local',
    voiceLocked: true,
    lockedEngine: 'local',
  });
  assert.equal(locked.voiceLocked, true);
  assert.equal(locked.lockedEngine, 'local');
  assert.equal(locked.voiceURI, 'ms-francisca');

  const defaults = VoiceCore.normalizeVoiceConfig({});
  assert.equal(defaults.voiceLocked, false);
  assert.equal(defaults.lockedEngine, '');
});

test('emotion detection and speech direction keep base voice locked while shifting emotion style', () => {
  assert.equal(VoiceCore.detectEmotionCue('Uau!! Que choque, não acredito nisso!'), 'chocado');
  assert.equal(VoiceCore.detectEmotionCue('Vem cá baixinho, deixa eu te falar em segredo...'), 'sussurro');
  const calmDir = VoiceCore.buildSpeechDirection('nero_velvet_formal', 'Olá, tudo bem?', 'neutro');
  const shockDir = VoiceCore.buildSpeechDirection('nero_velvet_formal', 'O quê?! Impossível!', 'chocado');
  assert.equal(calmDir.baseVoice, shockDir.baseVoice);
  assert.notEqual(calmDir.style, shockDir.style);
  assert.match(shockDir.style, /chocado|surpres/i);
});

test('matchVoiceByVisualCues handles front and back-view cues cleanly', () => {
  const matched = VoiceCore.matchVoiceByVisualCues('vista de costas com cabelo rosa curto e traje ninja vermelho');
  assert.ok(matched);
  assert.ok(matched.voiceProfile?.id);
  assert.ok(matched.confidence >= 0.45);
});

test('buildCustomVoiceRecord requires real ownerUid and enforces consent for uploaded audio', () => {
  assert.throws(
    () => VoiceCore.buildCustomVoiceRecord({ label: 'Minha Voz', provider: 'gemini_voice_design', stylePrompt: 'Voz feminina suave em português.' }, null),
    /Autenticação real obrigatória/i
  );

  assert.throws(
    () => VoiceCore.buildCustomVoiceRecord(
      { label: 'Upload sem consentimento', provider: 'elevenlabs', hasUploadedSample: true, consentAccepted: false },
      { id: 'u_real_1', displayName: 'Criador Real', handle: '@criadorreal' }
    ),
    /autorização e titularidade/i
  );

  const validDesign = VoiceCore.buildCustomVoiceRecord(
    { label: 'Voz Formal Aveludada', provider: 'gemini_voice_design', stylePrompt: 'Voz feminina suave e formal em português do Brasil.' },
    { id: 'u_real_1', displayName: 'Criador Real', handle: '@criadorreal' }
  );
  assert.equal(validDesign.ownerUid, 'u_real_1');
  assert.equal(validDesign.ownerHandle, '@criadorreal');
  assert.equal(validDesign.provider, 'gemini_voice_design');
});
