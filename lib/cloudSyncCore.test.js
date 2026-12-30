const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('./cloudSyncCore');

test('mergeFactsAppendOnly never wipes existing facts when incoming is empty', () => {
  const existing = [
    { id: 'nf_1', title: 'Física quântica', summary: 'Resumo original verificado.', updatedAt: 100 },
  ];
  const res = Core.mergeFactsAppendOnly(existing, []);
  assert.equal(res.facts.length, 1);
  assert.equal(res.facts[0].id, 'nf_1');
  assert.equal(res.added, 0);
});

test('mergeFactsAppendOnly deduplicates by id and keeps richer summary', () => {
  const existing = [
    { id: 'nf_1', title: 'Astronomia', summary: 'Curto.', updatedAt: 100 },
  ];
  const incoming = [
    { id: 'nf_1', title: 'Astronomia', summary: 'Resumo muito mais completo e verificado sobre astronomia.', updatedAt: 200 },
    { id: 'nf_2', title: 'Robótica', summary: 'Fato novo verificado sobre robótica.', updatedAt: 210 },
  ];
  const res = Core.mergeFactsAppendOnly(existing, incoming);
  assert.equal(res.facts.length, 2);
  assert.equal(res.added, 1);
  assert.equal(res.updated, 1);
  assert.match(res.facts.find((f) => f.id === 'nf_1').summary, /muito mais completo/);
});

test('mergeConversationsSafe preserves existing conversations and picks newer version', () => {
  const local = [
    { id: 'c1', title: 'Chat 1', messages: [{ role: 'user', content: 'Oi' }], updatedAt: 100 },
    { id: 'c2', title: 'Chat 2', messages: [{ role: 'user', content: 'Local' }], updatedAt: 300 },
  ];
  const cloud = [
    { id: 'c1', title: 'Chat 1 atualizado', messages: [{ role: 'user', content: 'Oi' }, { role: 'assistant', content: 'Olá' }], updatedAt: 500 },
    { id: 'c3', title: 'Chat 3 da nuvem', messages: [{ role: 'user', content: 'Nuvem' }], updatedAt: 200 },
  ];
  const merged = Core.mergeConversationsSafe(local, cloud);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((c) => c.id === 'c1').title, 'Chat 1 atualizado');
  assert.equal(merged.find((c) => c.id === 'c2').title, 'Chat 2');
  assert.equal(merged.find((c) => c.id === 'c3').title, 'Chat 3 da nuvem');

  // Empty cloud never wipes local
  assert.equal(Core.mergeConversationsSafe(local, []).length, 2);
});

test('mergeCustomVoicesSafe merges without losing voices', () => {
  const local = [{ id: 'v1', label: 'Aurora', createdAt: 100 }];
  const cloud = [
    { id: 'v1', label: 'Aurora Pro', createdAt: 100, updatedAt: 300 },
    { id: 'v2', label: 'Voz Nova', createdAt: 200 },
  ];
  const merged = Core.mergeCustomVoicesSafe(local, cloud);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((v) => v.id === 'v1').label, 'Aurora Pro');
});

test('sanitizeConversationForCloud drops oldest messages instead of corrupting JSON', () => {
  const bigMsg = 'a'.repeat(5500);
  const conv = {
    id: 'chat/with spaces',
    title: 'Teste',
    messages: Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, role: 'assistant', content: bigMsg, ts: i + 1 })),
    updatedAt: 999,
  };
  const clean = Core.sanitizeConversationForCloud(conv, 'uid-123');
  assert.equal(clean.convId, 'chat_with_spaces');
  assert.equal(clean.ownerId, 'uid-123');
  const serialized = JSON.stringify(clean);
  assert.doesNotThrow(() => JSON.parse(serialized));
  assert.ok(serialized.length < 180000);
  assert.ok(clean.messages.length >= 1);
});

test('safeJsonStringifyBounded always returns valid JSON', () => {
  const huge = {
    activeModel: 'nero-native-local',
    conversations: Array.from({ length: 20 }, () => ({ text: 'x'.repeat(20000) })),
  };
  const out = Core.safeJsonStringifyBounded(huge, 10000);
  assert.equal(out.trimmed, true);
  const parsed = JSON.parse(out.json);
  assert.equal(parsed.activeModel, 'nero-native-local');
});

test('resolveSyncBadgeState never fakes cloud status when unverified or signed out', () => {
  const unauth = Core.resolveSyncBadgeState({ signedIn: false, emailVerified: false });
  assert.equal(unauth.mode, 'local_only');
  assert.match(unauth.label, /Apenas local/);

  const unverified = Core.resolveSyncBadgeState({ signedIn: true, emailVerified: false });
  assert.equal(unverified.mode, 'local_only');

  const offline = Core.resolveSyncBadgeState({ signedIn: true, emailVerified: true }, { online: false });
  assert.equal(offline.mode, 'offline');

  const ok = Core.resolveSyncBadgeState({ signedIn: true, emailVerified: true, email: 'test@example.com', lastSyncAt: Date.now() });
  assert.equal(ok.mode, 'cloud');
  assert.match(ok.label, /Nuvem/);
});
