const test = require('node:test');
const assert = require('node:assert/strict');
const Sse = require('./sseParserCore');

test('consumeSseFrames handles event frames split across arbitrary chunks', () => {
  let buffer = '';
  const all = [];
  for (const chunk of ['event: del', 'ta\ndata: {"text":"ol', 'á"}\n\nevent: done\ndata: {"reply":"ok"}\n\n']) {
    const result = Sse.consumeSseFrames(buffer, chunk);
    buffer = result.remainder;
    all.push(...result.frames);
  }
  assert.equal(all.length, 2);
  assert.deepEqual(Sse.parseSseFrame(all[0]), { event: 'delta', data: '{"text":"olá"}', id: null, retry: null });
  assert.deepEqual(Sse.parseSseFrame(all[1]), { event: 'done', data: '{"reply":"ok"}', id: null, retry: null });
  assert.equal(buffer, '');
});

test('consumeSseFrames supports CRLF separators split between chunks and flushes an unterminated final frame', () => {
  let result = Sse.consumeSseFrames('', 'event: done\r');
  assert.equal(result.frames.length, 0);
  result = Sse.consumeSseFrames(result.remainder, '\ndata: {"reply":"complete"}\r', true);
  assert.equal(result.frames.length, 1);
  assert.deepEqual(Sse.parseSseFrame(result.frames[0]), {
    event: 'done', data: '{"reply":"complete"}', id: null, retry: null,
  });
});

test('parseSseFrame joins multiple data fields with newlines and ignores comments', () => {
  assert.deepEqual(Sse.parseSseFrame(': heartbeat\nevent: nexus_event\ndata: first\ndata: second\nid: 42\nretry: 2000'), {
    event: 'nexus_event',
    data: 'first\nsecond',
    id: '42',
    retry: 2000,
  });
});

test('flush processes remaining data and ignores empty frames', () => {
  const result = Sse.consumeSseFrames('', 'data: final', true);
  assert.equal(result.frames.length, 1);
  assert.equal(Sse.parseSseFrame(result.frames[0]).data, 'final');
  assert.equal(result.remainder, '');
});
