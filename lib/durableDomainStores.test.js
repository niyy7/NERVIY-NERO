const test = require('node:test');
const assert = require('node:assert/strict');

const DurableState = require('./durableStateStore');
const AiVault = require('./aiVaultCore');
const AppRules = require('./appRulesCore');
const FeatureSchedule = require('./featureScheduleCore');
const MemoryEvolution = require('./nexusMemoryEvolution');
const TaskEngine = require('./nexusTaskEngine');

function createFakeClient(initialRows) {
  const state = new Map(Object.entries(initialRows).map(([namespace, value]) => [
    namespace,
    { payload: structuredClone(value.payload), revision: value.revision || 1 },
  ]));

  const client = {
    async transaction(callback) {
      const snapshot = new Map([...state.entries()].map(([key, value]) => [key, structuredClone(value)]));
      const sql = (strings, ...values) => {
        const statement = strings.join('?').replace(/\\s+/g, ' ').trim().toUpperCase();
        if (statement.startsWith('SELECT PAYLOAD, REVISION FROM NERVIY_STATE_STORE')) {
          const row = snapshot.get(values[0]);
          return { collect: async () => row ? [structuredClone(row)] : [] };
        }
        if (statement.startsWith('UPDATE NERVIY_STATE_STORE SET PAYLOAD')) {
          const [payloadJson, namespace, expectedRevision] = values;
          const row = snapshot.get(namespace);
          if (!row || Number(row.revision) !== Number(expectedRevision)) {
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
        return await callback({ sql });
      } catch (error) {
        state.clear();
        for (const [key, value] of snapshot) state.set(key, value);
        throw error;
      }
    },
  };
  return { client, state };
}

test('AI Vault, memory, tasks, app rules and feature schedule use namespaced durable snapshots', async () => {
  const initial = {
    ai_vault: { payload: {}, revision: 2 },
    memory_evolution: { payload: { memories: [], skills: [], evaluations: [], experiments: [], collectiveInsights: [] }, revision: 3 },
    tasks: { payload: { items: [] }, revision: 4 },
    app_rules: { payload: {}, revision: 1 },
    feature_schedule: { payload: { version: 1, items: {}, updatedAt: 0 }, revision: 1 },
  };
  const fake = createFakeClient(initial);

  await DurableState.withStateTransaction(
    ['ai_vault', 'memory_evolution', 'tasks', 'app_rules', 'feature_schedule'],
    async () => {
      const vault = AiVault.readVault();
      vault.usageByUser.test_user = { provider: { tokensUsed: 12 } };
      AiVault.writeVault(vault);

      const memory = MemoryEvolution.readEvolutionStore();
      memory.memories.push({ id: 'mem_test', userId: 'test_user', title: 'Persistência', text: 'Teste isolado' });
      MemoryEvolution.writeEvolutionStore(memory);

      TaskEngine.writeTasksStore([{ id: 'task_test', userId: 'test_user', status: 'QUEUED' }]);

      const rules = AppRules.readRulesStore();
      rules.ageRating = 'all';
      AppRules.writeRulesStore(rules);

      const schedule = FeatureSchedule.readScheduleStore();
      schedule.items['feature:test'] = { state: 'in_dev', note: 'Teste de persistência' };
      FeatureSchedule.writeScheduleStore(schedule);
    },
    { client: fake.client }
  );

  assert.equal(fake.state.get('ai_vault').payload.usageByUser.test_user.provider.tokensUsed, 12);
  assert.equal(fake.state.get('memory_evolution').payload.memories[0].id, 'mem_test');
  assert.equal(fake.state.get('tasks').payload.items[0].id, 'task_test');
  assert.equal(fake.state.get('app_rules').payload.ageRating, 'all');
  assert.equal(fake.state.get('feature_schedule').payload.items['feature:test'].state, 'in_dev');
  for (const [namespace, value] of fake.state) assert.equal(value.revision, initial[namespace].revision + 1);
});
