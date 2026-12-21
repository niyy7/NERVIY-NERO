const test = require('node:test');
const assert = require('node:assert/strict');
const Goku = require('./gokuSurfaceCore.js');

test('Goku forms cycle cleanly Base -> SSJ -> Ultra Instinct -> Base', () => {
  const st = Goku.createGokuState({ planet: 'moon' });
  assert.equal(st.form, 'base');
  assert.equal(Goku.cycleGokuForm(st), 'ssj');
  assert.equal(Goku.cycleGokuForm(st), 'ui');
  assert.equal(Goku.cycleGokuForm(st), 'base');
});

test('Goku Moon and Mars gravity environments stay distinct and terrain ridges stay low', () => {
  assert.equal(Goku.getPlanetEnv('moon').gravity, 1.62);
  assert.equal(Goku.getPlanetEnv('mars').gravity, 3.72);
  for (const p of ['moon', 'mars']) {
    const h = Goku.groundHeightAt(54, 0, p);
    assert.ok(h >= -2 && h <= 4.5, `Expected low horizon ridge on ${p}, got ${h}`);
  }
});

test('Goku chargeable Kamehameha transitions idle -> charge -> fire -> cooldown -> idle and consumes ki', () => {
  const st = Goku.createGokuState({ planet: 'mars' });
  const initialKi = st.ki;
  assert.equal(Goku.startKamehamehaCharge(st), true);
  assert.equal(st.kameStage, 'charge');
  for (let i = 0; i < 10; i++) Goku.stepGokuPhysics(st, {}, 0.05);
  assert.ok(st.kameCharge > 0.3);
  assert.equal(Goku.releaseKamehameha(st), true);
  assert.equal(st.kameStage, 'fire');
  assert.ok(st.ki < initialKi);
  for (let i = 0; i < 60; i++) Goku.stepGokuPhysics(st, {}, 0.05);
  assert.equal(st.kameStage, 'idle');
});

test('Goku 3-hit melee combo cycles 1 -> 2 -> 3 and flight rises against gravity', () => {
  const st = Goku.createGokuState({ planet: 'moon' });
  assert.equal(Goku.triggerMeleeCombo(st), 1);
  assert.equal(Goku.triggerMeleeCombo(st), 2);
  assert.equal(Goku.triggerMeleeCombo(st), 3);

  const startY = st.y;
  assert.equal(Goku.toggleFlight(st), true);
  for (let i = 0; i < 15; i++) {
    Goku.stepGokuPhysics(st, { jump: true }, 0.04);
  }
  assert.ok(st.y > startY + 1.5, 'Expected Goku to ascend while flying');
});
