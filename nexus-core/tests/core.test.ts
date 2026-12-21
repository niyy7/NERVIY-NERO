import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNexusCoreApp } from '../src/app.js';
import { loadConfig, redactSensitiveText } from '../src/config/env.js';
import { SimulatedTestAiProvider } from '../src/ai/provider.js';

test('NEXUS CORE healthcheck e readiness respondem sem banco ativo com estado honesto', async () => {
  const cfg = loadConfig({ ...process.env, NODE_ENV: 'test', POSTGRES_HOST: '', POSTGRES_PASSWORD: '' });
  const app = await buildNexusCoreApp(cfg);
  try {
    const healthRes = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(healthRes.statusCode, 200);
    const healthJson = healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, 'nexus-core');
    assert.equal(healthJson.budgetTier, 'FREE_R0');

    const readyRes = await app.inject({ method: 'GET', url: '/api/v1/ready' });
    assert.equal(readyRes.statusCode, 200);
    const readyJson = readyRes.json();
    assert.equal(readyJson.readyForDatabase, false);
    assert.equal(readyJson.database.configured, false);
  } finally {
    await app.close();
  }
});

test('NEXUS CORE expõe compatibilidade ARM64, OpenAPI JSON e contratos sem duplicação', async () => {
  const cfg = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const app = await buildNexusCoreApp(cfg);
  try {
    const armRes = await app.inject({ method: 'GET', url: '/api/v1/system/arm64' });
    assert.equal(armRes.statusCode, 200);
    const armJson = armRes.json();
    assert.equal(armJson.report.oracleAmpereA1Ready, true);
    assert.ok(armJson.report.dockerTargetPlatforms.includes('linux/arm64'));

    const contractsRes = await app.inject({ method: 'GET', url: '/api/v1/integrations/contracts' });
    assert.equal(contractsRes.statusCode, 200);
    const ids = contractsRes.json().contracts.map((c: { id: string }) => c.id);
    for (const expected of ['NEXUS_AXIOM', 'FLOCK', 'KLYRATALK', 'VYNTARA', 'SANTRA', 'AUTH_CORE', 'MEMORY_CORE', 'FILES_CORE', 'AI_CORE']) {
      assert.ok(ids.includes(expected), `Contrato ausente: ${expected}`);
    }

    const openApiRes = await app.inject({ method: 'GET', url: '/docs/json' });
    assert.equal(openApiRes.statusCode, 200);
    assert.equal(openApiRes.json().info.title, 'NEXUS CORE API');
  } finally {
    await app.close();
  }
});

test('NEXUS CORE valida handshake, mascara segredos e bloqueia provedor simulado fora de testes', async () => {
  const masked = redactSensitiveText('Erro AIzaSyDemoSecret1234567890abcd e sk-or-v1-secret123456');
  assert.equal(masked.includes('AIza'), false);
  assert.equal(masked.includes('sk-or-v1'), false);

  assert.throws(() => new SimulatedTestAiProvider('production'), /estritamente proibido/i);
  const testAi = new SimulatedTestAiProvider('test');
  const simOut = await testAi.complete({ prompt: 'Teste' });
  assert.equal(simOut.simulatedForTest, true);

  const cfg = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const app = await buildNexusCoreApp(cfg);
  try {
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations/handshake',
      payload: { moduleId: 'INVALID_MOD', callerVersion: '1.0' },
    });
    assert.equal(badRes.statusCode, 400);

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations/handshake',
      payload: { moduleId: 'NEXUS_AXIOM', callerVersion: '1.0.6' },
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.json().accepted, true);
  } finally {
    await app.close();
  }
});
