const test = require('node:test');
const assert = require('node:assert/strict');

const DurableState = require('./durableStateStore');

function createFakeClient(initialRows = {}) {
  const state = new Map(Object.entries(initialRows).map(([namespace, value]) => [
    namespace,
    {
      payload: structuredClone(value.payload),
      revision: value.revision || 1,
    },
  ]));

  let forcedConflict = false;
  let transactionCalls = 0;

  const client = {
    async transaction(callback) {
      transactionCalls += 1;
      const snapshot = new Map([...state.entries()].map(([key, value]) => [key, structuredClone(value)]));

      const sql = (strings, ...values) => {
        const statement = strings.join('?').replace(/\s+/g, ' ').trim().toUpperCase();

        if (statement.startsWith('SELECT PAYLOAD, REVISION FROM NERVIY_STATE_STORE')) {
          const row = snapshot.get(values[0]);
          return { collect: async () => row ? [structuredClone(row)] : [] };
        }

        if (statement.startsWith('UPDATE NERVIY_STATE_STORE SET PAYLOAD')) {
          const [payloadJson, namespace, expectedRevision] = values;
          const row = snapshot.get(namespace);
          if (forcedConflict || !row || Number(row.revision) !== Number(expectedRevision)) {
            return { collect: async () => [] };
          }
          row.payload = JSON.parse(payloadJson);
          row.revision += 1;
          state.set(namespace, row);
          return { collect: async () => [{ revision: row.revision }] };
        }

        throw new Error(`SQL inesperado no teste: ${statement}`);
      };

      try {
        const result = await callback({ sql });
        return result;
      } catch (error) {
        state.clear();
        for (const [key, value] of snapshot) state.set(key, value);
        throw error;
      }
    },
  };

  return {
    client,
    state,
    get transactionCalls() { return transactionCalls; },
    forceConflict(value = true) { forcedConflict = value; },
  };
}

test('withStateTransaction loads state and persists only namespaces explicitly marked dirty', async () => {
  const fake = createFakeClient({
    accounts: { payload: { users: [], economy: { systemReserve: 5 } }, revision: 4 },
    flock: { payload: { posts: [] }, revision: 2 },
  });

  await DurableState.withStateTransaction(['flock', 'accounts', 'accounts'], async () => {
    const accounts = DurableState.readState('accounts');
    accounts.economy.systemReserve += 10;
    assert.deepEqual(DurableState.readState('flock'), { posts: [] });
    DurableState.writeState('accounts', accounts);
  }, { client: fake.client });

  assert.equal(fake.state.get('accounts').payload.economy.systemReserve, 15);
  assert.equal(fake.state.get('accounts').revision, 5);
  assert.deepEqual(fake.state.get('flock').payload, { posts: [] });
  assert.equal(fake.state.get('flock').revision, 2);
  assert.equal(fake.transactionCalls, 1);
});

test('withStateTransaction rejects a missing namespace rather than creating an empty account state', async () => {
  const fake = createFakeClient({});

  await assert.rejects(
    DurableState.withStateTransaction(['accounts'], async () => {}, { client: fake.client }),
    (error) => error.code === 'DATABASE_STATE_NOT_INITIALIZED'
  );
});

test('withStateTransaction aborts the entire transaction on a revision conflict', async () => {
  const fake = createFakeClient({
    accounts: { payload: { users: [], economy: { systemReserve: 0 } }, revision: 7 },
    flock: { payload: { posts: [] }, revision: 3 },
  });
  fake.forceConflict();

  await assert.rejects(
    DurableState.withStateTransaction(['accounts', 'flock'], async () => {
      const accounts = DurableState.readState('accounts');
      accounts.economy.systemReserve = 100;
      DurableState.writeState('accounts', accounts);

      const flock = DurableState.readState('flock');
      flock.posts.push({ id: 'p1' });
      DurableState.writeState('flock', flock);
    }, { client: fake.client }),
    (error) => error.code === 'DATABASE_REVISION_CONFLICT'
  );

  assert.equal(fake.state.get('accounts').revision, 7);
  assert.equal(fake.state.get('accounts').payload.economy.systemReserve, 0);
  assert.equal(fake.state.get('flock').revision, 3);
  assert.deepEqual(fake.state.get('flock').payload.posts, []);
});

test('database context enforces namespace boundaries and rejects nested transactions', async () => {
  const fake = createFakeClient({
    accounts: { payload: { users: [] }, revision: 1 },
  });

  await assert.rejects(
    DurableState.withStateTransaction(['unknown'], async () => {}, { client: fake.client }),
    (error) => error.code === 'DATABASE_NAMESPACE_INVALID'
  );

  await DurableState.withStateTransaction(['accounts'], async () => {
    assert.throws(
      () => DurableState.readState('flock'),
      (error) => error.code === 'DATABASE_NAMESPACE_NOT_LOADED'
    );
    await assert.rejects(
      DurableState.withStateTransaction(['accounts'], async () => {}, { client: fake.client }),
      (error) => error.code === 'DATABASE_NESTED_TRANSACTION'
    );
  }, { client: fake.client });
});
