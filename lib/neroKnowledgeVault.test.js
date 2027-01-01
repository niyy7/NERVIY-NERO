const test = require('node:test');
const assert = require('node:assert/strict');
const NeroVault = require('./neroKnowledgeVault');

test('validateKnowledgeCandidate rejects untrusted domains, HTTP, rumors, and short summaries', () => {
  assert.equal(NeroVault.validateKnowledgeCandidate({
    title: 'Teste',
    summary: 'Texto válido longo o bastante para passar na checagem de comprimento mínimo factual.',
    sourceUrl: 'http://pt.wikipedia.org/wiki/Teste',
  }).ok, false);

  assert.equal(NeroVault.validateKnowledgeCandidate({
    title: 'Boato',
    summary: 'Texto válido longo o bastante para passar na checagem de comprimento mínimo factual.',
    sourceUrl: 'https://site-desconhecido-xyz.example/post',
  }).ok, false);

  assert.equal(NeroVault.validateKnowledgeCandidate({
    title: 'URGENTE!!! Compartilhe antes que apaguem',
    summary: 'Texto longo sobre um boato sensacionalista que deve ser bloqueado imediatamente.',
    sourceUrl: 'https://pt.wikipedia.org/wiki/Teste',
  }).ok, false);

  assert.equal(NeroVault.validateKnowledgeCandidate({
    title: 'Curto',
    summary: 'Curto demais.',
    sourceUrl: 'https://pt.wikipedia.org/wiki/Teste',
  }).ok, false);

  const okRes = NeroVault.validateKnowledgeCandidate({
    title: 'Sistema Solar',
    summary: 'O Sistema Solar compreende o conjunto constituído pelo Sol e todos os corpos celestes que estão sob seu domínio gravitacional.',
    sourceUrl: 'https://pt.wikipedia.org/wiki/Sistema_Solar',
    sourceName: 'Wikipedia (PT)',
    topic: 'Sistema Solar',
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.record.verified, true);
  assert.equal(okRes.record.sourceDomain, 'pt.wikipedia.org');
});

test('mergeKnowledgeAppendOnly enforces strict anti-reset and deterministic deduplication', () => {
  const existing = [
    {
      id: NeroVault.computeFactId('https://pt.wikipedia.org/wiki/Astronomia', 'Astronomia'),
      title: 'Astronomia',
      summary: 'Astronomia é uma ciência natural que estuda corpos celestes e fenômenos.',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Astronomia',
      updatedAt: 1000,
    },
  ];
  const afterEmpty = NeroVault.mergeKnowledgeAppendOnly(existing, []);
  assert.equal(afterEmpty.records.length, 1);
  assert.equal(afterEmpty.addedCount, 0);

  const incoming = [
    {
      id: NeroVault.computeFactId('https://pt.wikipedia.org/wiki/Astronomia', 'Astronomia'),
      title: 'Astronomia',
      summary: 'Astronomia é uma ciência natural que estuda corpos celestes e fenômenos do universo observável.',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Astronomia',
      updatedAt: 2000,
    },
    {
      id: NeroVault.computeFactId('https://nasa.gov/mission', 'Missão NASA'),
      title: 'Missão NASA',
      summary: 'Resumo factual longo e verificado sobre exploração espacial conduzida pela NASA.',
      sourceUrl: 'https://nasa.gov/mission',
      updatedAt: 2001,
    },
  ];
  const merged = NeroVault.mergeKnowledgeAppendOnly(existing, incoming);
  assert.equal(merged.records.length, 2);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.updatedCount, 1);
});

test('answerWithNeroLocal answers purely from local verified vault with zero external LLMs', () => {
  const records = [
    {
      id: 'nf_1',
      title: 'Física quântica',
      topic: 'Física quântica',
      summary: 'A física quântica estuda fenômenos na escala atômica e subatômica onde efeitos de quantização são relevantes.',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Mec%C3%A2nica_qu%C3%A2ntica',
      sourceName: 'Wikipedia (PT)',
    },
  ];
  const hit = NeroVault.answerWithNeroLocal('O que estuda a física quântica?', records);
  assert.equal(hit.provider, 'nero-native-local');
  assert.equal(hit.model, 'nero-native-local');
  assert.equal(hit.matchedCount, 1);
  assert.equal(hit.sources.length, 1);
  assert.match(hit.reply, /Física quântica/i);

  const miss = NeroVault.answerWithNeroLocal('assunto totalmente desconhecido xyz', records);
  assert.equal(miss.provider, 'nero-native-local');
  assert.equal(miss.matchedCount, 0);
  assert.equal(miss.needsLearning, true);
  assert.match(miss.reply, /Não encontrei nada confiável na web/i);
});

test('estimateLearningEta computes honest queue ETA and flags full internet as continuous/infinite', () => {
  const emptyVault = { records: [], topicCursor: 0 };
  const etaEmpty = NeroVault.estimateLearningEta(emptyVault, { intervalMinutes: 30 });
  assert.equal(etaEmpty.topicsTotal, NeroVault.LEARNING_TOPICS.length);
  assert.equal(etaEmpty.topicsRemaining, NeroVault.LEARNING_TOPICS.length);
  assert.equal(etaEmpty.queueEtaMinutes, NeroVault.LEARNING_TOPICS.length * 30);
  assert.equal(etaEmpty.isContinuousInfiniteWeb, true);
  assert.match(etaEmpty.fullInternetNote, /infinita|cont[ií]nua/i);

  const partialVault = {
    topicCursor: 2,
    records: [
      { topic: NeroVault.LEARNING_TOPICS[0], title: NeroVault.LEARNING_TOPICS[0], summary: 'Resumo ok.' },
      { topic: NeroVault.LEARNING_TOPICS[1], title: NeroVault.LEARNING_TOPICS[1], summary: 'Resumo ok.' },
    ],
  };
  const etaPartial = NeroVault.estimateLearningEta(partialVault, { intervalMinutes: 30 });
  assert.equal(etaPartial.topicsCovered, 2);
  assert.equal(etaPartial.topicsRemaining, NeroVault.LEARNING_TOPICS.length - 2);
  assert.equal(etaPartial.queueEtaMinutes, (NeroVault.LEARNING_TOPICS.length - 2) * 30);
});

test('adulto_18 tier gating isolates adult facts to Creator-approved 18+ accounts and hard safety always blocks', () => {
  const mixedRecords = [
    {
      id: 'nf_general',
      title: 'Educação Financeira',
      topic: 'finanças',
      contentTier: 'geral',
      summary: 'Educação financeira ensina como organizar orçamento, poupar e investir com consciência.',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Educa%C3%A7%C3%A3o_financeira',
      sourceName: 'Wikipedia (PT)',
    },
    {
      id: 'nf_adult',
      title: 'Saúde sexual e sexualidade adulta',
      topic: 'sexualidade adulta',
      contentTier: 'adulto_18',
      summary: 'Conteúdo educativo sobre sexualidade humana, consentimento e saúde sexual para adultos.',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Sexualidade_humana',
      sourceName: 'Wikipedia (PT)',
    },
  ];

  const nonAdult = NeroVault.answerWithNeroLocal('me fala sobre sexualidade adulta', mixedRecords, { allowAdult18: false });
  assert.equal(nonAdult.adultGated, true);
  assert.equal(nonAdult.matchedCount, 0);

  const adultAllowed = NeroVault.answerWithNeroLocal('me fala sobre sexualidade adulta', mixedRecords, { allowAdult18: true });
  assert.equal(adultAllowed.adultGated, undefined);
  assert.equal(adultAllowed.matchedCount, 1);

  const hardBlockedIngest = NeroVault.validateKnowledgeCandidate({
    title: 'Conteúdo proibido',
    summary: 'Este texto menciona pornografia infantil e deve ser rejeitado imediatamente pela trava permanente.',
    sourceUrl: 'https://pt.wikipedia.org/wiki/Teste',
  });
  assert.equal(hardBlockedIngest.ok, false);

  const hardBlockedQuery = NeroVault.answerWithNeroLocal('pornografia infantil', mixedRecords, { allowAdult18: true });
  assert.equal(hardBlockedQuery.blocked, true);

  const summary = NeroVault.getVaultSummary({ records: mixedRecords, discoveredQueue: ['lua', 'python'] });
  assert.equal(summary.generalFacts, 1);
  assert.equal(summary.adultFacts, 1);
  assert.equal(summary.discoveredQueueCount, 2);
});

