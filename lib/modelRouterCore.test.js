const test = require('node:test');
const assert = require('node:assert/strict');
const ModelRouter = require('./modelRouterCore');

test('isNerviyNativeAlias recognizes all NERVIY native model identifiers', () => {
  assert.equal(ModelRouter.isNerviyNativeAlias('nerviy-core'), true);
  assert.equal(ModelRouter.isNerviyNativeAlias('nerviy-core-v2'), true);
  assert.equal(ModelRouter.isNerviyNativeAlias('nerviy-native'), true);
  assert.equal(ModelRouter.isNerviyNativeAlias('nexus-neural-free'), true);
  assert.equal(ModelRouter.isNerviyNativeAlias('gemini-helium'), false);
});

test('selectRoute maps NERVIY native alias to active free real provider with nerviy-native personaMode', () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key-for-router-1234567890';
  try {
    const picked = ModelRouter.selectRoute({
      requestedModel: 'nerviy-core',
      vault: { providers: {} },
    });
    assert.equal(picked.ok, true);
    assert.equal(picked.aliasModel, 'nerviy-core');
    assert.equal(picked.personaMode, 'nerviy-native');
    assert.equal(picked.selectedRoute.provider, 'gemini');
    assert.equal(picked.selectedRoute.tier, 'FREE');
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});
