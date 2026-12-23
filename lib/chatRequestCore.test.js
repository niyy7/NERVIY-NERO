const test = require('node:test');
const assert = require('node:assert/strict');
const { buildChatHistory } = require('./chatRequestCore');

test('retry after assistant response appends the outgoing prompt after the old answer', () => {
  const history = buildChatHistory([
    { role: 'user', text: 'Pergunta inicial' },
    { role: 'assistant', text: 'Resposta anterior' },
  ], { outgoingText: 'Refaça a resposta', skipUserEcho: true });
  assert.equal(history.length, 3);
  assert.equal(history.at(-1).role, 'user');
  assert.equal(history.at(-1).content[0].text, 'Refaça a resposta');
});

test('paid confirmation retry does not duplicate an outgoing prompt already in history', () => {
  const history = buildChatHistory([{ role: 'user', text: 'Pergunta com modelo pago' }], {
    outgoingText: 'Pergunta com modelo pago', skipUserEcho: true,
  });
  assert.equal(history.length, 1);
  assert.equal(history[0].content[0].text, 'Pergunta com modelo pago');
});

test('skipUserEcho appends a different outgoing prompt after the current user message', () => {
  const history = buildChatHistory([{ role: 'user', text: 'Pergunta anterior' }], {
    outgoingText: 'Nova solicitação', skipUserEcho: true,
  });
  assert.equal(history.length, 2);
  assert.equal(history.at(-1).content[0].text, 'Nova solicitação');
});

test('retry images are retained only on the outgoing user message', () => {
  const image = 'data:image/jpeg;base64,AAAA';
  const history = buildChatHistory([
    { role: 'user', text: 'Observe esta imagem', imageOmitted: true },
    { role: 'assistant', text: 'Não entendi, tente novamente.' },
  ], { outgoingText: 'Observe esta imagem', images: [image], skipUserEcho: true });
  assert.equal(history.at(-1).role, 'user');
  assert.equal(history.at(-1).content[0].text, 'Observe esta imagem');
  assert.deepEqual(history.at(-1).content[1], { type: 'input_image', image_url: image });
});

test('history is bounded after adding the outgoing prompt', () => {
  const messages = Array.from({ length: 25 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user', text: 'Mensagem ' + index,
  }));
  const history = buildChatHistory(messages, { outgoingText: 'Última pergunta', skipUserEcho: true, limit: 20 });
  assert.equal(history.length, 20);
  assert.equal(history.at(-1).content[0].text, 'Última pergunta');
});