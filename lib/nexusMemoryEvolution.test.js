const test = require('node:test');
const assert = require('node:assert/strict');
const Evolution = require('./nexusMemoryEvolution');

test('scrubCollectivePii strips emails, IPs, phones and blocks credentials/API keys', () => {
  const scrubbed = Evolution.scrubCollectivePii(
    'Fale com fellipe@example.com no IP 192.168.1.42 ou (11) 98765-4321 sobre Blender 5.3.0'
  );
  assert.equal(scrubbed.includes('fellipe@example.com'), false);
  assert.equal(scrubbed.includes('192.168.1.42'), false);
  assert.equal(scrubbed.includes('98765-4321'), false);
  assert.match(scrubbed, /\[email-removido\]/);
  assert.match(scrubbed, /\[ip-removido\]/);
  assert.match(scrubbed, /\[contato-removido\]/);
  assert.match(scrubbed, /Blender 5\.3\.0/);

  assert.equal(Evolution.scrubCollectivePii('Minha chave e ' + 'AIza' + 'SyD1234567890abcdefghijklmno'), '');
  assert.equal(Evolution.scrubCollectivePii('Use ' + 'sk-proj' + '1234567890abcdefghij para autenticar'), '');
});

test('recordCollectiveInteraction & buildCollectiveIntelligenceInsights aggregate anonymized insights safely', () => {
  const store = { memories: [], skills: [], evaluations: [], experiments: [], collectiveInsights: [] };

  // Credential payload must be ignored
  const blocked = Evolution.recordCollectiveInteraction(store, {
    prompt: 'Qual a API key?',
    takeaway: 'Use ' + 'sk-' + '12345678901234567890 no servidor',
    intentMode: 'conversational',
  });
  assert.equal(blocked, null);
  assert.equal(store.collectiveInsights.length, 0);

  // Legitimate anonymized interaction
  const first = Evolution.recordCollectiveInteraction(store, {
    prompt: 'Como criar espada low poly no Blender Android 5.3.0?',
    takeaway: 'Use bmesh com bevel suave e material Principled BSDF metalico.',
    intentMode: 'blender_3d',
    model: 'nexus',
    rating: 'up',
  });
  assert.ok(first);
  assert.equal(first.score, 2);
  assert.equal(first.interactions, 1);

  // Related interaction reinforces existing insight
  const reinforced = Evolution.recordCollectiveInteraction(store, {
    prompt: 'Dica extra para criar espada low poly no Blender com bevel e Principled BSDF',
    takeaway: 'Adicione modificador Subdivision leve apos o bevel na espada.',
    intentMode: 'blender_3d',
    model: 'nexus',
    rating: 'up',
  });
  assert.equal(store.collectiveInsights.length, 1);
  assert.equal(reinforced.interactions, 2);
  assert.equal(reinforced.score, 4);

  const hints = Evolution.buildCollectiveIntelligenceInsights(store, 'espada blender bevel', 3);
  assert.equal(hints.length, 1);
  assert.match(hints[0].takeaway, /bevel|Principled BSDF|Subdivision/i);
});
