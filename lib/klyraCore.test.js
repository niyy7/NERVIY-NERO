const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Accounts = require('./accountsCore');
const Klyra = require('./klyraCore');

function makeCreatorUser(overrides = {}) {
  return {
    id: 'usr_creator',
    username: 'cane_wyizard',
    displayName: 'Fellipe Alves',
    email: Accounts.CREATOR_EMAIL,
    role: 'creator',
    emailVerified: true,
    ...overrides,
  };
}

function makeMemberUser(overrides = {}) {
  return {
    id: 'usr_member',
    username: 'ana_member',
    displayName: 'Ana Silva',
    email: 'ana@example.com',
    role: 'member',
    emailVerified: true,
    ...overrides,
  };
}

test('filterCharacters matches by name, tag, description, creator and category', () => {
  const byName = Klyra.filterCharacters(Klyra.SEED_CHARACTERS, { query: 'kael', category: 'Popular' });
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, 'klyra_kael');

  const byTag = Klyra.filterCharacters(Klyra.SEED_CHARACTERS, { query: 'samurai', category: 'Popular' });
  assert.equal(byTag.length, 1);
  assert.equal(byTag[0].id, 'klyra_akira');

  const byCreator = Klyra.filterCharacters(Klyra.SEED_CHARACTERS, { query: '@klyra_studio', category: 'Romance' });
  assert.equal(byCreator.length, 1);
  assert.equal(byCreator[0].id, 'klyra_lyra');
});

test('upsertCharacter validates required inputs and enforces ownership', () => {
  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-test-${Date.now()}.json`));
  const member = makeMemberUser();
  const other = makeMemberUser({ id: 'usr_other', email: 'other@example.com' });

  assert.throws(
    () => Klyra.upsertCharacter(store, { name: 'X', shortDescription: 'desc ok', persona: 'persona valida com dez chars' }, member),
    /mínimo 2 caracteres/i
  );

  const created = Klyra.upsertCharacter(store, {
    name: 'Renji Tachibana',
    shortDescription: 'Mestre ferreiro de espadas luminosas em Kyoto.',
    persona: 'Você é um ferreiro sábio e calmo que cria lâminas sob encomenda.',
    category: 'Anime',
    tags: ['Espadas', 'Kyoto'],
    avatarUrl: Klyra.STARTER_ASSETS.akira,
  }, member);

  assert.ok(created.id.startsWith('klyra_'));
  assert.equal(created.creatorId, member.id);

  assert.throws(
    () => Klyra.upsertCharacter(store, {
      id: created.id,
      name: 'Renji Modificado',
      shortDescription: 'Tentativa não autorizada',
      persona: 'Persona alterada por outro usuário',
    }, other),
    /não tem permissão/i
  );
});

test('toggleFavorite updates favorite list and count idempotently', () => {
  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-fav-${Date.now()}.json`));
  const before = store.characters.find((c) => c.id === 'klyra_kael').favoriteCount;

  const r1 = Klyra.toggleFavorite(store, 'klyra_kael', 'owner_1');
  assert.equal(r1.favorited, true);
  assert.equal(r1.favoriteCount, before + 1);

  const r2 = Klyra.toggleFavorite(store, 'klyra_kael', 'owner_1');
  assert.equal(r2.favorited, false);
  assert.equal(r2.favoriteCount, before);
});

test('thread edit, regenerate preparation, and memory updates work cleanly', () => {
  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-thread-${Date.now()}.json`));
  const char = store.characters[0];
  const thread = Klyra.getOrCreateThread(store, 'owner_1', char);
  const userMsg = Klyra.appendMessage(thread, 'user', 'Qual é o plano?');
  const aiMsg = Klyra.appendMessage(thread, 'assistant', '*Olho o mapa.* Vamos invadir às 22h.');

  const edited = Klyra.editMessageAt(thread, userMsg.id, 'Qual é o plano alternativo?');
  assert.equal(edited.text, 'Qual é o plano alternativo?');
  assert.equal(edited.edited, true);

  Klyra.prepareRegenerateHistory(thread, aiMsg.id);
  assert.equal(thread.messages[thread.messages.length - 1].id, userMsg.id);

  const memories = Klyra.setThreadMemories(thread, ['Codinome do usuário é Phantom', { text: 'Prefere missões furtivas' }]);
  assert.equal(memories.length, 2);
});

test('Global Rules RBAC strictly allows only verified Creator and hides rules from others', () => {
  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-rbac-${Date.now()}.json`));
  const creator = makeCreatorUser();
  const member = makeMemberUser();
  const spoofCreator = makeMemberUser({ role: 'creator', emailVerified: true });
  const unverifiedCreator = makeCreatorUser({ emailVerified: false });

  assert.equal(Klyra.isCreatorGlobalRulesAuthorized(null), false);
  assert.equal(Klyra.isCreatorGlobalRulesAuthorized(member), false);
  assert.equal(Klyra.isCreatorGlobalRulesAuthorized(spoofCreator), false);
  assert.equal(Klyra.isCreatorGlobalRulesAuthorized(unverifiedCreator), false);
  assert.equal(Klyra.isCreatorGlobalRulesAuthorized(creator), true);

  assert.throws(
    () => Klyra.saveGlobalRule(store, { title: 'Regra Hack', directive: 'Tentar injetar regra global.' }, member),
    /Acesso restrito/i
  );

  const memberOverview = Klyra.toClientOverview(store, { ownerKey: member.id, viewerUser: member });
  assert.equal(memberOverview.isCreatorAdmin, false);
  assert.equal('globalRules' in memberOverview, false);

  const creatorOverview = Klyra.toClientOverview(store, { ownerKey: creator.id, viewerUser: creator });
  assert.equal(creatorOverview.isCreatorAdmin, true);
  assert.ok(Array.isArray(creatorOverview.globalRules));

  const added = Klyra.saveGlobalRule(store, {
    title: 'Tom Cinematográfico',
    directive: 'Sempre inclua detalhes sensoriais sutis no cenário.',
    priority: 250,
    enabled: true,
  }, creator);

  const disabledRule = Klyra.saveGlobalRule(store, {
    id: undefined,
    title: 'Regra Inativa',
    directive: 'Esta diretriz não deve ir ao prompt enquanto desativada.',
    priority: 50,
    enabled: false,
  }, creator);

  const prompt = Klyra.buildKlyraSystemInstruction({
    character: store.characters[0],
    globalRules: store.globalRules,
    memories: [{ text: 'Usuário usa jaqueta prata' }],
    mode: 'reply',
  });

  assert.ok(prompt.includes('Sempre inclua detalhes sensoriais sutis no cenário.'));
  assert.ok(!prompt.includes('Esta diretriz não deve ir ao prompt enquanto desativada.'));
  assert.ok(prompt.includes('Usuário usa jaqueta prata'));

  Klyra.deleteGlobalRule(store, disabledRule.id, creator);
  assert.ok(store.globalRules.some((r) => r.id === added.id));
});

test('buildHachirokuSceneDataUrl generates valid SVG data URI safely', () => {
  const dataUrl = Klyra.buildHachirokuSceneDataUrl({
    title: 'Teste <script>alert(1)</script>',
    mood: 'Chuva Neon',
    lightingPreset: 'neon_rain',
  });
  assert.ok(dataUrl.startsWith('data:image/svg+xml;base64,'));
  const decoded = Buffer.from(dataUrl.split(',')[1], 'base64').toString('utf8');
  assert.ok(!decoded.includes('<script>'));
});

test('readKlyraStore persists cleanly to disk', () => {
  const tmpFile = path.join(os.tmpdir(), `klyra-disk-${Date.now()}.json`);
  try {
    const store = Klyra.readKlyraStore(tmpFile);
    assert.equal(store.characters.length, Klyra.SEED_CHARACTERS.length);
    assert.ok(store.characters.length >= 11);
    store.characters[0].chatCount += 1;
    Klyra.writeKlyraStore(store, tmpFile);
    const reloaded = Klyra.readKlyraStore(tmpFile);
    assert.equal(reloaded.characters[0].chatCount, store.characters[0].chatCount);
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
});

test('SEED_CHARACTERS start at 0 real metrics, recordCharacterView deduplicates per owner, NSFW filtering & mood telemetry work', () => {
  for (const ch of Klyra.SEED_CHARACTERS) {
    assert.equal(ch.viewCount, 0);
    assert.equal(ch.chatCount, 0);
    assert.equal(ch.favoriteCount, 0);
  }
  assert.ok(Klyra.KLYRA_CATEGORIES.includes('NSFW +18'));
  const adultSeedIds = ['klyra_clara_mae', 'klyra_helena_tia', 'klyra_yuuji_femboy', 'klyra_valeria_futa', 'klyra_morgana_maduro'];
  for (const id of adultSeedIds) {
    const found = Klyra.SEED_CHARACTERS.find((c) => c.id === id);
    assert.ok(found, `missing adult seed ${id}`);
    assert.equal(found.nsfw, true);
    assert.equal(found.category, 'NSFW +18');
  }

  assert.equal(Klyra.isSafeKlyraImageUrl('https://cdn.example.com/portrait.webp'), true);
  assert.equal(Klyra.isSafeKlyraImageUrl('http://insecure.example.com/portrait.jpg'), false);
  assert.equal(Klyra.isSafeKlyraImageUrl('javascript:alert(1)'), false);

  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-views-${Date.now()}.json`));
  const v1 = Klyra.recordCharacterView(store, 'klyra_kael', 'owner_a');
  const v2 = Klyra.recordCharacterView(store, 'klyra_kael', 'owner_a');
  const v3 = Klyra.recordCharacterView(store, 'klyra_kael', 'owner_b');
  assert.equal(v1.counted, true);
  assert.equal(v2.counted, false);
  assert.equal(v3.counted, true);
  assert.equal(v3.viewCount, 2);

  const creator = makeCreatorUser();
  const nsfwChar = Klyra.upsertCharacter(store, {
    name: 'Nyx Velvet',
    shortDescription: 'Personagem adulta consensual +18 para testes.',
    persona: 'Você é intensa, madura e envolvente em roleplay adulto consensual.',
    category: 'NSFW +18',
    nsfw: true,
    avatarUrl: Klyra.STARTER_ASSETS.nyx,
  }, creator);
  assert.equal(nsfwChar.nsfw, true);
  assert.equal(Klyra.filterCharacters(store.characters, { includeNsfw: false }).some((c) => c.id === nsfwChar.id), false);
  assert.equal(Klyra.filterCharacters(store.characters, { includeNsfw: true, category: 'NSFW +18' }).some((c) => c.id === nsfwChar.id), true);

  const mood = Klyra.deriveCharacterMoodTelemetry({ messages: [] }, 'Adoro ficar perto de você com tanto carinho!', '*Sorrio suavemente e toco sua mão.* "Eu estava esperando você dizer isso."');
  assert.ok(mood && mood.moodLabel && mood.reactionHint);
  assert.ok(mood.affection >= 45 && mood.affection <= 100);
  assert.ok(mood.trust >= 40 && mood.trust <= 100);
});

test('OpenRouterFreePool builds :free candidates from live pools, deduplicates, caps at 5, and .env.example stays clean', () => {
  const Pool = require('./openRouterFreePool');
  const livePool = [
    'openrouter/free',
    'google/gemma-4-31b-it:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'qwen/qwen3-coder:free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
    'nvidia/nemotron-3-ultra-550b-a55b:free',
  ];
  const fromLive = Pool.buildFallbackCandidates('google/gemma-4-31b-it:free', livePool);
  assert.equal(fromLive.length, 5);
  assert.equal(fromLive[0], 'google/gemma-4-31b-it:free');
  assert.equal(new Set(fromLive).size, fromLive.length);
  assert.ok(fromLive.includes('openrouter/free'));
  assert.ok(fromLive.includes('meta-llama/llama-3.3-70b-instruct:free'));

  const fromDefault = Pool.buildFallbackCandidates('', []);
  assert.deepEqual(fromDefault, Pool.VERIFIED_FREE_DEFAULTS.slice(0, 5));

  const envText = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');
  const activeVars = envText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  assert.deepEqual(activeVars, ['NEXUS_CLOSED_BETA=1']);
});

test('KlyraTalk organizes Mulheres, Futas, Trans, Femboy categories, preserves GIFs, and includes relationship/scene metadata', () => {
  for (const cat of ['Mulheres', 'Futas', 'Trans', 'Femboy']) {
    assert.ok(Klyra.KLYRA_CATEGORIES.includes(cat), `missing category ${cat}`);
    const list = Klyra.filterCharacters(Klyra.SEED_CHARACTERS, { category: cat, includeNsfw: true });
    assert.ok(list.length >= 1, `expected characters in ${cat}`);
  }
  assert.equal(Klyra.isSafeKlyraImageUrl('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), true);
  assert.equal(Klyra.isSafeKlyraImageUrl('/public/assets/klyra/klyra_gif_smile.gif'), true);

  const gifChars = Klyra.SEED_CHARACTERS.filter((c) => /\.gif$/i.test(c.avatarUrl));
  assert.ok(gifChars.length >= 4, 'expected native GIF character covers');
  for (const ch of Klyra.SEED_CHARACTERS) {
    assert.ok(ch.relationshipToUser && ch.sceneIntro, `character ${ch.id} missing relationshipToUser or sceneIntro`);
  }
});

test('KlyraTalk v3 supports Sarada Uchiha Adulta GIF +18, Orbs, Narrative Styles, Cards, Affection, Subscriptions, Blocking, and Comments', () => {
  const milo = Klyra.SEED_CHARACTERS.find((c) => c.id === 'klyra_gif_milo_femboy');
  assert.ok(milo, 'expected klyra_gif_milo_femboy seed character');
  assert.equal(milo.category, 'NSFW +18');
  assert.match(milo.name, /Sarada Uchiha/i);
  assert.equal(milo.nsfw, true);
  assert.match(milo.avatarUrl, /\.gif$/i);

  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-v3-${Date.now()}.json`));
  const member = makeMemberUser();
  const thread = Klyra.getOrCreateThread(store, member.id, milo);
  assert.equal(thread.writingMode, 'chat');
  assert.equal(thread.narrativeStyle, 'sovereign');
  assert.ok(thread.permanentMemory && Array.isArray(thread.permanentMemory.pinned));
  assert.ok(thread.orbs && typeof thread.orbs.sweet === 'number');

  const cards = Klyra.getCharacterScenarioCards(milo, store.gallery);
  assert.ok(cards.length >= 2);

  thread.xp = 15;
  const prog = Klyra.advanceThreadProgress(thread, 'Fico perto de você e sorrio muito com carinho', 'Eu também queria ficar aqui com você.');
  assert.ok(prog.level >= 2);

  const resetOut = Klyra.resetThreadAffection(thread);
  assert.equal(resetOut.level, 1);
  assert.equal(resetOut.xp, 0);
  assert.equal(resetOut.affectionPct, 12);

  const prompt = Klyra.buildKlyraSystemInstruction({
    character: milo,
    thread: {
      ...thread,
      writingMode: 'novel',
      narrativeStyle: 'sovereign',
      orbs: { ...thread.orbs, passion: 88 },
      permanentMemory: {
        pinned: ['Usa capa vermelha'],
        bond: { events: 'Encontro secreto na mansão gótica', agreements: '', items: '' },
        characterSheet: 'Sarada adulta',
        userSheet: 'Viajante noturno',
      },
    },
    scenarioCard: cards[0],
  });
  assert.ok(prompt.includes('MODO NOVEL'));
  assert.ok(prompt.includes('Viajante noturno'));
  assert.ok(prompt.includes('Encontro secreto na mansão gótica'));
  assert.ok(prompt.includes('Usa capa vermelha'));
  assert.ok(prompt.includes('Orbs de Personalidade'));

  const sub = Klyra.toggleCreatorSubscription(store, member.id, milo.creatorHandle);
  assert.equal(sub.subscribed, true);
  const subFeed = Klyra.filterCharacters(store.characters, { onlyCreatorHandles: sub.subscriptions, includeNsfw: true });
  assert.ok(subFeed.some((c) => c.id === milo.id));

  const blk = Klyra.toggleBlockCharacter(store, member.id, milo.id);
  assert.equal(blk.blocked, true);

  const comments = Klyra.addCharacterComment(store, milo.id, member.id, member, 'Personagem incrível!');
  assert.equal(comments.length, 1);
  const liked = Klyra.toggleCommentLike(store, milo.id, comments[0].id, member.id);
  assert.equal(liked[0].likesCount, 1);

  const mUser = Klyra.appendMessage(thread, 'user', 'Oi!');
  Klyra.attachMediaToMessage(thread, mUser.id, milo.avatarUrl);
  assert.equal(thread.messages[thread.messages.length - 1].imageUrl, milo.avatarUrl);
  const del = Klyra.deleteMessageAt(thread, mUser.id);
  assert.equal(del.id, mUser.id);

  const settings = Klyra.updateUserSettings(store, member.id, {
    language: 'pt-BR',
    fontSize: 'large',
    enterToSend: true,
    personaName: 'Fllipe',
    voicePresets: [{ name: 'Voz Grave', engine: 'nexus_clone', voiceHint: 'Grave e calma', speed: 0.95 }],
  });
  assert.equal(settings.fontSize, 'large');
  assert.equal(settings.enterToSend, true);
  assert.equal(settings.personaName, 'Fllipe');
  assert.equal(settings.voicePresets.length, 1);
  assert.equal(settings.voicePresets[0].name, 'Voz Grave');
  assert.equal(settings.voicePresets[0].speed, 0.95);
});

test('KlyraTalk v4 supports deduplicated seed catalog, age verification isolation, lorebook matching, stories, rankings, import/export, check-in, usage, and group threads', () => {
  const kael = Klyra.SEED_CHARACTERS.find((c) => c.id === 'klyra_kael');
  assert.ok(kael, 'expected klyra_kael seed character');
  assert.equal(Klyra.SEED_CHARACTERS.find((c) => c.id === 'klyra_noah'), undefined, 'duplicate klyra_noah should be removed');
  const uniqueCovers = new Set(Klyra.SEED_CHARACTERS.map((c) => c.avatarUrl));
  assert.equal(uniqueCovers.size, Klyra.SEED_CHARACTERS.length, 'every seed character must have a unique cover');

  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-v4-${Date.now()}.json`));
  const member = makeMemberUser();
  const minorOwner = 'usr:minor_test';
  const adultOwner = 'usr:adult_test';

  // Teen / unverified isolation
  const minorRes = Klyra.verifyUserAge(store, minorOwner, {
    birthDate: '2011-05-15',
    preferredCategories: ['Feminino'],
    acceptedTerms: true,
  });
  assert.equal(minorRes.isAdult, false);
  assert.equal(minorRes.settings.communityTier, 'teen_sfw');
  const minorOverview = Klyra.toClientOverview(store, { ownerKey: minorOwner, includeNsfw: true });
  assert.ok(!minorOverview.categories.includes('NSFW +18'));
  assert.ok(minorOverview.characters.every((c) => !c.nsfw && c.category !== 'NSFW +18'));

  // Adult verified access with 90-day TTL
  const adultRes = Klyra.verifyUserAge(store, adultOwner, {
    birthDate: '1995-03-10',
    preferredCategories: ['Masculino'],
    acceptedTerms: true,
  });
  assert.equal(adultRes.isAdult, true);
  assert.equal(adultRes.settings.communityTier, 'adult_18');
  assert.ok(adultRes.settings.ageRevalidateAfter > Date.now());

  // Lorebook CRUD & keyword matching
  const lb = Klyra.upsertLorebook(store, {
    title: 'Arquivo Greyhaven',
    world: 'Greyhaven',
    entries: [
      { title: 'Estação', keywords: ['greyhaven', 'doca 4'], content: 'Estação orbital antiga.', priority: 200 },
      { title: 'Chave', keywords: ['janela de retorno'], content: 'Fenda de trânsito.', priority: 100 },
    ],
  }, member);
  const hits = Klyra.matchLorebookEntries(store.lorebooks, [lb.id], 'Encontre-me na doca 4 sobre a janela de retorno.');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].title, 'Estação');

  // Story CRUD
  const story = Klyra.upsertStory(store, {
    title: 'Crônicas da Doca',
    world: 'Greyhaven',
    description: 'Mistério espacial',
    chapters: [{ title: 'Prólogo', content: 'As luzes falharam.' }],
  }, member);
  assert.equal(story.chapters.length, 1);

  // Import / Export card
  const exported = Klyra.exportCharacterCard(kael);
  assert.equal(exported.spec, 'klyratalk_card_v1');
  const preview = Klyra.parseImportedCharacterCard(exported);
  assert.equal(preview.name, kael.name);
  assert.equal(preview.missingFields.length, 0);

  // Daily check-in & usage summary
  const c1 = Klyra.performDailyCheckIn(store, adultOwner);
  assert.equal(c1.alreadyCheckedIn, false);
  assert.ok(c1.reward > 0);
  const c2 = Klyra.performDailyCheckIn(store, adultOwner);
  assert.equal(c2.alreadyCheckedIn, true);
  Klyra.recordUsage(store, adultOwner, { model: 'gemini:gemini-helium', provider: 'gemini', operation: 'chat', tokensApprox: 120 });
  const usage = Klyra.getUsageSummary(store, adultOwner);
  assert.equal(usage.requestsToday, 1);
  assert.equal(usage.tokensApproxMonth, 120);

  // Rankings & group threads
  const charRanks = Klyra.computeCharacterRankings(store.characters, store, { period: 'weekly', includeNsfw: false });
  assert.ok(charRanks.length >= 1);
  assert.equal(charRanks[0].rank, 1);
  const creatorRanks = Klyra.computeCreatorRankings(store.characters, store, { period: 'weekly', includeNsfw: false });
  assert.ok(creatorRanks.length >= 1);

  const safeIds = store.characters.filter((c) => !c.nsfw).slice(0, 2).map((c) => c.id);
  const grp = Klyra.createGroupThread(store, adultOwner, { title: 'Equipe Teste', characterIds: safeIds });
  assert.equal(grp.participants.length, 2);

  // Cleanup
  Klyra.deleteStory(store, story.id, member);
  Klyra.deleteLorebook(store, lb.id, member);
});

test('KlyraTalk v5 enforces cardVersion, 30-day soft-delete, rejection telemetry, and MediaStore moderation/dedup/limits', () => {
  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-v5-${Date.now()}.json`));
  const member = makeMemberUser();
  const created = Klyra.upsertCharacter(store, {
    name: 'Vespera QA',
    shortDescription: 'Personagem para teste de versionamento e soft-delete.',
    persona: 'Você é objetiva, direta e ajuda em testes automatizados.',
    avatarUrl: Klyra.STARTER_ASSETS.nyx,
  }, member);
  assert.equal(created.cardVersion, 1);

  const updated = Klyra.upsertCharacter(store, {
    id: created.id,
    name: 'Vespera QA v2',
    shortDescription: 'Versão atualizada para teste.',
    persona: 'Você é objetiva, direta e ajuda em testes automatizados.',
    avatarUrl: Klyra.STARTER_ASSETS.nyx,
  }, member);
  assert.equal(updated.cardVersion, 2);

  const rej = Klyra.recordRejectedResponse(store, { characterId: created.id, ownerKey: member.id, reason: 'user_dislike' });
  assert.equal(rej.recorded, true);
  assert.equal(store.characters.find((c) => c.id === created.id).rejectedCount, 1);

  Klyra.deleteCharacter(store, created.id, member);
  const deletedObj = store.characters.find((c) => c.id === created.id);
  assert.ok(deletedObj.deletedAt > 0);
  assert.ok(!Klyra.filterCharacters(store.characters, { includeNsfw: true }).some((c) => c.id === created.id));

  const Media = require('./klyraMediaStore');
  assert.equal(Media.MEDIA_LIMITS.photo.maxBytes, 77 * 1024 * 1024);
  assert.equal(Media.MEDIA_LIMITS.chat_bg.maxBytes, 300 * 1024 * 1024);
  assert.equal(Media.MEDIA_LIMITS.video_18.maxBytes, 10 * 1024 * 1024 * 1024);
  assert.equal(Media.MEDIA_LIMITS.video_18.maxDurationSec, 1020);
  const modBlock = Media.classifyContentForModeration({ title: 'underage teen', caption: '', tags: [] });
  assert.equal(modBlock.status, 'blocked_age_failure');
  const modOk = Media.classifyContentForModeration({ title: 'Cinematic night scene 18+', caption: 'adult art', tags: ['cinema'] });
  assert.equal(modOk.status, 'approved');

  const AiVault = require('./aiVaultCore');
  const tmpVault = path.join(os.tmpdir(), `ai-vault-test-${Date.now()}.json`);
  const pol = AiVault.updateProviderPolicy('openrouter', { adultRoleplayEnabled: true }, tmpVault);
  assert.equal(pol.adultRoleplayEnabled, true);
  const reloadedVault = AiVault.readVault(tmpVault);
  assert.equal(reloadedVault.policies.openrouter.adultRoleplayEnabled, true);
  try { fs.unlinkSync(tmpVault); } catch {}
});

test('KlyraScaleRouter handles circuit breaker, ranking, concurrency locks, and long-conversation variety', () => {
  const ScaleRouter = require('./klyraScaleRouter');
  const bus = new ScaleRouter.ScaleStateBus();
  const t0 = 1_000_000;

  const kFree = ScaleRouter.makeCandidateKey('openrouter', 'model-a:free');
  const kAdult = ScaleRouter.makeCandidateKey('groq', 'model-b');
  const kSlow = ScaleRouter.makeCandidateKey('mistral', 'model-c:free');

  assert.equal(ScaleRouter.isCandidateAvailable(kFree, { bus, now: t0 }), true);

  // Open circuit immediately on 503 / 429 and skip until cooldown expires
  const hOpen = ScaleRouter.recordCandidateFailure(kFree, { statusCode: 503, message: 'Service Unavailable' }, { bus, now: t0 });
  assert.equal(hOpen.state, 'open');
  assert.equal(ScaleRouter.isCandidateAvailable(kFree, { bus, now: t0 + 1_000 }), false);

  // Half-open after cooldown, then closed on success
  assert.equal(ScaleRouter.isCandidateAvailable(kFree, { bus, now: hOpen.openUntil + 1 }), true);
  assert.equal(bus.getHealth(kFree).state, 'half_open');
  const hClosed = ScaleRouter.recordCandidateSuccess(kFree, 620, { bus, now: hOpen.openUntil + 50 });
  assert.equal(hClosed.state, 'closed');
  assert.equal(hClosed.consecutiveFailures, 0);

  // Ranking prioritizes adultRoleplayEnabled for adultMode and skips cooling-down models
  ScaleRouter.recordCandidateFailure(kSlow, { statusCode: 429, message: 'rate limit' }, { bus, now: t0 });
  ScaleRouter.recordCandidateSuccess(kAdult, 500, { bus, now: t0 });
  const ranked = ScaleRouter.rankCandidates([
    { headerProviderId: 'mistral', model: 'model-c:free', adultRoleplayEnabled: true },
    { headerProviderId: 'openrouter', model: 'model-a:free', adultRoleplayEnabled: false },
    { headerProviderId: 'groq', model: 'model-b', adultRoleplayEnabled: true },
  ], { adultMode: true, bus, now: t0 + 500 });
  assert.equal(ranked[0].key, kAdult);
  assert.ok(!ranked.some((c) => c.key === kSlow), 'cooling-down candidate should be skipped');

  // If every candidate is cooling down, still probe the soonest-expiring ones
  const allOpenBus = new ScaleRouter.ScaleStateBus();
  ScaleRouter.recordCandidateFailure(kFree, { statusCode: 503 }, { bus: allOpenBus, now: t0 });
  ScaleRouter.recordCandidateFailure(kAdult, { statusCode: 429 }, { bus: allOpenBus, now: t0 + 5_000 });
  const probed = ScaleRouter.rankCandidates([
    { headerProviderId: 'openrouter', model: 'model-a:free' },
    { headerProviderId: 'groq', model: 'model-b' },
  ], { bus: allOpenBus, now: t0 + 6_000 });
  assert.equal(probed.length, 2);
  assert.equal(probed[0].key, kFree);

  // Concurrency turn locks prevent duplicate simultaneous turns
  const lockKey = ScaleRouter.createTurnKey('usr_1', 'char_1');
  assert.equal(bus.acquireLock(lockKey, 10_000, t0), true);
  assert.equal(bus.acquireLock(lockKey, 10_000, t0 + 1_000), false);
  bus.releaseLock(lockKey);
  assert.equal(bus.acquireLock(lockKey, 10_000, t0 + 1_500), true);

  // Long-conversation variety engine rotates beats and flags repeated openings/bigrams
  const history = [
    { role: 'assistant', text: '*Olho fundo* Senti seu olhar agora mesmo naquela sala escura.' },
    { role: 'user', text: 'E aí?' },
    { role: 'assistant', text: '*Chego perto* Senti seu olhar intenso demais para ignorar hoje.' },
  ];
  const d1 = ScaleRouter.buildLongConversationVarietyDirective(history, 'reply');
  const d2 = ScaleRouter.buildLongConversationVarietyDirective([...history, { role: 'user', text: 'Continua' }], 'continue');
  assert.ok(d1.includes('Aberturas recentes proibidas'));
  assert.ok(d1.includes('senti seu') || d1.includes('seu olhar'));
  assert.ok(d2.includes('Continue avançando a cena'));
  assert.notEqual(d1.split('\n')[1], d2.split('\n')[1], 'narrative beat should rotate between turns');
});

test('KlyraTalk v6 supports automatic multi-character acting, anonymized NEXUS learning bridge, and PolyBuzz profile settings', () => {
  const ScaleRouter = require('./klyraScaleRouter');
  const MemoryEvolution = require('./nexusMemoryEvolution');

  // 1. Automatic multi-character detection
  const npc1 = ScaleRouter.detectSupportingCharacters('Eu olho pra sua mãe e dou um sorriso calmo', 'Elena');
  assert.ok(npc1.active.some((c) => /mãe/i.test(c.label)), 'should detect "sua mãe" as active supporting character');
  const npc2 = ScaleRouter.detectSupportingCharacters('Viro para Marina e depois chamo sua irmã', 'Elena', npc1.active, {
    catalogNames: ['Marina', 'Kael'],
  });
  assert.equal(npc2.active.length, 2, 'should cap active supporting characters at 2');
  const dir = ScaleRouter.buildMultiCharacterSceneDirective({ name: 'Elena' }, npc2.active);
  assert.ok(dir.includes('Elena') && dir.includes('CENA MULTI-PERSONAGEM'));

  const exited = ScaleRouter.detectSupportingCharacters('Agora ela foi embora e ficamos a sós', 'Elena', npc1.active);
  assert.equal(exited.active.length, 0, 'should clear supporting characters on scene exit cue');
  assert.equal(exited.exited, true);

  // 2. Anonymized KlyraTalk -> NEXUS conversational learning bridge
  const tmpEvo = path.join(os.tmpdir(), `nexus-evo-klyra-${Date.now()}.json`);
  const evoStore = MemoryEvolution.readEvolutionStore(tmpEvo);
  const rawSecret = 'SEGREDO_PRIVADO_USUARIO_XYZ_999';
  MemoryEvolution.recordKlyraConversationalSignal(evoStore, {
    userText: `Oi, quero criar um roteiro misterioso ${rawSecret}`,
    replyText: `Posso abrir uma cena misteriosa com ritmo natural? ${rawSecret}`,
    signalType: 'engagement',
    adultTier: false,
    multiCharacter: true,
    styleTag: 'multi_character',
  });
  MemoryEvolution.recordKlyraConversationalSignal(evoStore, {
    userText: 'Clima adulto sensual intenso',
    replyText: 'Sinto seu beijo e desejo adulto consensual.',
    signalType: 'engagement',
    adultTier: true,
    multiCharacter: false,
    styleTag: 'narrative_novel',
  });
  MemoryEvolution.recordKlyraConversationalSignal(evoStore, {
    userText: 'Clima adulto sensual sem verificação',
    replyText: 'Sinto seu beijo e desejo adulto consensual.',
    signalType: 'engagement',
    adultTier: false,
    multiCharacter: false,
  });

  const evoJson = JSON.stringify(evoStore);
  assert.ok(!evoJson.includes(rawSecret), 'must NEVER persist raw private chat text');
  assert.equal(evoStore.klyraCollectiveSignals.totalSignals, 3);
  assert.equal(evoStore.klyraCollectiveSignals.adultTierSignals, 1);
  assert.equal(evoStore.klyraCollectiveSignals.multiCharacterSignals, 1);
  const sfwInsight = MemoryEvolution.buildKlyraStyleInsightsForNexus(evoStore, { isAdultVerified: false, pureMode: false });
  const adultInsight = MemoryEvolution.buildKlyraStyleInsightsForNexus(evoStore, { isAdultVerified: true, pureMode: false });
  assert.ok(!/madura consensual|mature_consensual/i.test(sfwInsight), 'must block mature_consensual tone outside adult tier');
  assert.ok(/klyratalk/i.test(adultInsight) && /klyratalk/i.test(sfwInsight));
  try { fs.unlinkSync(tmpEvo); } catch {}

  // 3. New profile & settings fields persist cleanly
  const store = Klyra.readKlyraStore(path.join(os.tmpdir(), `klyra-v6-${Date.now()}.json`));
  const member = makeMemberUser();
  const s = Klyra.updateUserSettings(store, member.id, {
    displayName: 'Fellipe alves',
    gender: 'Masculino',
    publicGender: true,
    birthDate: '2002-01-31',
    systemFontSize: true,
    autoVoicePlay: true,
    pushNotifications: false,
    nexusEmotionLearning: true,
  });
  assert.equal(s.displayName, 'Fellipe alves');
  assert.equal(s.publicGender, true);
  assert.equal(s.birthDate, '2002-01-31');
  assert.equal(s.systemFontSize, true);
  assert.equal(s.autoVoicePlay, true);
  assert.equal(s.pushNotifications, false);
  assert.equal(s.nexusEmotionLearning, true);
});

