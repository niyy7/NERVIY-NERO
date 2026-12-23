const test = require('node:test');
const assert = require('node:assert/strict');

const DurableApi = require('./durableApi');
const DurableState = require('./durableStateStore');

function makeFakeClient(initialPayload, options = {}) {
  const state = {
    payload: structuredClone(initialPayload),
    revision: 1,
  };

  return {
    state,
    async transaction(callback) {
      const snapshot = structuredClone(state);
      const tx = {
        sql(strings, ...values) {
          const statement = strings.join('?').replace(/\s+/g, ' ').trim().toUpperCase();

          if (statement.startsWith('SELECT PAYLOAD, REVISION FROM NERVIY_STATE_STORE')) {
            return {
              collect: async () => [{
                payload: structuredClone(state.payload),
                revision: state.revision,
              }],
            };
          }

          if (statement.startsWith('UPDATE NERVIY_STATE_STORE SET PAYLOAD')) {
            if (options.forceConflict) return { collect: async () => [] };
            const [payloadJson, namespace, expectedRevision] = values;
            assert.equal(namespace, 'accounts');
            if (Number(expectedRevision) !== state.revision) return { collect: async () => [] };
            state.payload = JSON.parse(payloadJson);
            state.revision += 1;
            return { collect: async () => [{ revision: state.revision }] };
          }

          throw new Error(`SQL inesperado: ${statement}`);
        },
      };

      try {
        return await callback(tx);
      } catch (error) {
        state.payload = snapshot.payload;
        state.revision = snapshot.revision;
        throw error;
      }
    },
  };
}

function makeTargetResponse() {
  const headers = {};
  const chunks = [];
  return {
    statusCode: 200,
    headers,
    ended: false,
    body: '',
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
    },
    getHeader(name) {
      return headers[String(name).toLowerCase()];
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    },
    end(chunk) {
      if (chunk !== undefined) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      this.body = Buffer.concat(chunks).toString('utf8');
      this.ended = true;
    },
  };
}

test('durable API wrapper commits before flushing a successful response', async () => {
  const fake = makeFakeClient({ users: [] });
  const target = makeTargetResponse();
  let responseWasBuffered = false;

  await DurableApi.runDurableHandler(
    { method: 'POST' },
    target,
    ['accounts'],
    async (_req, res) => {
      const accounts = DurableState.readState('accounts');
      accounts.users.push({ id: 'test-user' });
      DurableState.writeState('accounts', accounts);

      res.statusCode = 201;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));

      responseWasBuffered = !target.ended;
    },
    { force: true, client: fake }
  );

  assert.equal(responseWasBuffered, true);
  assert.equal(target.ended, true);
  assert.equal(target.statusCode, 201);
  assert.equal(JSON.parse(target.body).ok, true);
  assert.deepEqual(fake.state.payload.users, [{ id: 'test-user' }]);
  assert.equal(fake.state.revision, 2);
});

test('durable API wrapper returns a generic 503 and never flushes success after a revision conflict', async () => {
  const fake = makeFakeClient({ users: [] }, { forceConflict: true });
  const target = makeTargetResponse();

  await DurableApi.runDurableHandler(
    { method: 'POST' },
    target,
    ['accounts'],
    async (_req, res) => {
      const accounts = DurableState.readState('accounts');
      accounts.users.push({ id: 'must-not-persist' });
      DurableState.writeState('accounts', accounts);
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true }));
    },
    { force: true, client: fake }
  );

  assert.equal(target.ended, true);
  assert.equal(target.statusCode, 503);
  assert.equal(JSON.parse(target.body).code, 'DURABLE_STORAGE_UNAVAILABLE');
  assert.equal(target.body.includes('must-not-persist'), false);
  assert.deepEqual(fake.state.payload.users, []);
  assert.equal(fake.state.revision, 1);
});
