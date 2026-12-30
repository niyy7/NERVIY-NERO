const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('./klyraStudioFeatures');

test('navigation definitions have zero duplicate route ids between bottom tabs and drawer extras', () => {
  const bottomIds = new Set(F.KLYRA_BOTTOM_TABS.map((t) => t.id));
  assert.equal(F.KLYRA_BOTTOM_TABS.length, 5);
  assert.equal(bottomIds.size, 5);
  for (const extra of F.KLYRA_DRAWER_EXTRAS) {
    assert.equal(bottomIds.has(extra.id), false, `duplicate route found: ${extra.id}`);
  }
});

test('swipe variations keep original, cap at 6, and navigate cleanly', () => {
  const msg = { id: 'm1', role: 'assistant', text: 'Primeira fala' };
  F.ensureMessageVariants(msg);
  assert.deepEqual(msg.variants, ['Primeira fala']);
  for (let i = 2; i <= 7; i += 1) {
    F.addMessageVariant(msg, `Variação ${i}`, { model: 'gemini:gemini-helium' });
  }
  assert.equal(msg.variants.length, F.MAX_SWIPE_VARIANTS);
  assert.equal(msg.variants[0], 'Primeira fala');
  assert.equal(msg.activeVariantIdx, 5);
  F.selectMessageVariant(msg, 0);
  assert.equal(msg.text, 'Primeira fala');
});

test('editMessageText and rewindThreadToMessage update thread deterministically', () => {
  const thread = {
    id: 't1',
    messages: [
      { id: '1', role: 'user', text: 'Oi' },
      { id: '2', role: 'assistant', text: 'Olá', variants: ['Olá'], activeVariantIdx: 0 },
      { id: '3', role: 'user', text: 'Tudo bem?' },
      { id: '4', role: 'assistant', text: 'Tudo sim!' },
    ],
  };
  F.editMessageText(thread, '2', 'Olá, bem-vindo!');
  assert.equal(thread.messages[1].text, 'Olá, bem-vindo!');
  assert.equal(thread.messages[1].variants[0], 'Olá, bem-vindo!');

  const rew = F.rewindThreadToMessage(thread, '2', { inclusive: true });
  assert.equal(rew.keptCount, 2);
  assert.equal(rew.removedCount, 2);
  assert.equal(thread.messages.length, 2);
});

test('forkThreadFromMessage deep-clones without mutating parent thread', () => {
  const parent = {
    id: 'parent',
    title: 'Café',
    messages: [
      { id: 'a', role: 'user', text: 'Cheguei' },
      { id: 'b', role: 'assistant', text: 'Senta aqui', variants: ['Senta aqui'], activeVariantIdx: 0 },
      { id: 'c', role: 'user', text: 'Vou embora' },
    ],
    memories: [{ id: 'mem1', text: 'Chuva lá fora' }],
  };
  const forked = F.forkThreadFromMessage(parent, 'b');
  assert.notEqual(forked.id, parent.id);
  assert.equal(forked.parentThreadId, 'parent');
  assert.equal(forked.messages.length, 2);
  forked.messages[1].text = 'Outro destino';
  assert.equal(parent.messages[1].text, 'Senta aqui');
  assert.equal(parent.messages.length, 3);
});

test('pins, in-chat search and 300+ message windowing stay fast and accurate', () => {
  const msgs = [];
  for (let i = 0; i < 320; i += 1) {
    msgs.push({ id: `m_${i}`, role: i % 2 ? 'assistant' : 'user', text: i === 42 ? 'Segredo da chave dourada' : `Linha ${i}` });
  }
  const thread = { messages: msgs };
  const pinRes = F.toggleMessagePin(thread, 'm_42');
  assert.equal(pinRes.pinned, true);
  assert.equal(F.getPinnedMessages(thread).length, 1);

  const hits = F.searchThreadMessages(thread, 'chave dourada');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'm_42');

  const win = F.sliceVisibleMessages(thread.messages, 40);
  assert.equal(win.items.length, 40);
  assert.equal(win.hiddenCount, 280);
  assert.equal(win.items[0].id, 'm_280');
});

test('slash commands and OOC extractor parse correctly', () => {
  const c1 = F.parseSlashCommand('/nota mais tensão e falas curtas');
  assert.equal(c1.cmd, '/nota');
  assert.equal(c1.arg, 'mais tensão e falas curtas');
  assert.equal(F.parseSlashCommand('oi tudo bem'), null);

  const ooc = F.extractOocInstruction('(OOC: mude o clima para mistério) Eu olho para a janela');
  assert.equal(ooc.ooc, 'mude o clima para mistério');
  assert.equal(ooc.text, 'Eu olho para a janela');
});

test('writing presets, author note and scenarios respect SFW vs adult tier', () => {
  const sfw = F.listScenariosForTier(false);
  const adult = F.listScenariosForTier(true);
  assert.equal(sfw.some((s) => s.adultOnly), false);
  assert.equal(adult.some((s) => s.adultOnly), true);

  const directive = F.buildPresetAndNoteDirective({
    writingPreset: 'short',
    authorsNote: 'Foco em diálogo rápido',
    sceneSummary: 'Eles estão no terraço.',
  });
  assert.match(directive, /CURTA & ÁGIL/i);
  assert.match(directive, /Foco em diálogo rápido/);
  assert.match(directive, /Eles estão no terraço/);
});

test('multi-persona upsert/delete enforces limits and default switching', () => {
  let { list, persona } = F.upsertPersona([], { name: 'Lucas', traits: 'Observador', isDefault: true });
  assert.equal(list.length, 1);
  assert.equal(persona.isDefault, true);
  ({ list } = F.upsertPersona(list, { name: 'Kael', traits: 'Calmo', isDefault: true }));
  assert.equal(list.length, 2);
  assert.equal(list.filter((p) => p.isDefault).length, 1);
  list = F.deletePersona(list, persona.id);
  assert.equal(list.length, 1);
});

test('group speaker rotation avoids repeating same speaker back to back', () => {
  const ids = ['c1', 'c2', 'c3'];
  assert.equal(F.pickNextGroupSpeaker(ids, []), 'c1');
  assert.equal(F.pickNextGroupSpeaker(ids, [{ role: 'assistant', characterId: 'c1' }]), 'c2');
  assert.equal(F.pickNextGroupSpeaker(ids, [{ role: 'assistant', characterId: 'c3' }]), 'c1');
  assert.equal(F.pickNextGroupSpeaker(ids, [{ role: 'assistant', characterId: 'c1' }], 'c3'), 'c3');
});

test('empty-reply guard strips thought blocks and rejects blank output', () => {
  assert.equal(F.sanitizeAiReplyText('<think>raciocínio</think>Olá!'), 'Olá!');
  assert.equal(F.isUsableAiReply('<think>só isso</think>   '), false);
  assert.equal(F.isUsableAiReply('error'), false);
  assert.equal(F.isUsableAiReply('*Sorri* "Bom te ver."'), true);
});

test('NERO learning scrubs PII/secrets, isolates adult tier and preserves legacy flag', () => {
  assert.equal(F.scrubTextForNeroSignal('meu email a@b.com senha api sk-1234567890abcdef1234'), '');
  assert.equal(F.isNeroLearningEnabled({ nexusEmotionLearning: false }), false);
  assert.equal(F.isNeroLearningEnabled({ neroEmotionLearning: true, nexusEmotionLearning: false }), true);

  const thread = {
    messages: [
      { role: 'user', text: 'Me beija agora com desejo' },
      { role: 'assistant', text: '*Te puxo para perto* "Você me deixa louca de paixão."' },
    ],
  };
  const sfwScan = F.analyzeThreadForNero(thread, { isAdultCharacter: true, adultAllowed: false });
  assert.equal(sfwScan.adultHits, 0);
  assert.equal(sfwScan.emotionCounts.mature_consensual || 0, 0);

  const adultScan = F.analyzeThreadForNero(thread, { isAdultCharacter: true, adultAllowed: true });
  assert.equal(adultScan.adultHits, 1);
  assert.equal(adultScan.emotionCounts.mature_consensual, 1);
});

test('quick reply suggestions return exactly 3 items', () => {
  const arr = F.buildContextualQuickReplies({ lastBotText: 'O que você acha disso?', charName: 'Clara', adultAllowed: false });
  assert.equal(arr.length, 3);
  const parsed = F.parseQuickRepliesJson('```json\n["Oi tudo bem?","*Sorri* Vamos lá.","E depois?"]\n```');
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0], 'Oi tudo bem?');
});
