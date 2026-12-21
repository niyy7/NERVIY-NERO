const test = require('node:test');
const assert = require('node:assert/strict');
const Lunar = require('./lunarSasukeCore');

test('groundHeightAt keeps landing pad flat near (0,0) and elevates crater rim perimeter', () => {
  assert.equal(Lunar.groundHeightAt(0, 0), 0);
  assert.equal(Lunar.groundHeightAt(3, 3), 0);
  const rimH = Lunar.groundHeightAt(Lunar.WORLD_RADIUS, 0);
  const cornerH = Lunar.groundHeightAt(70, 70);
  assert.ok(rimH > 0.35 && rimH < 3.5, `Expected gentle raised perimeter ridge, got ${rimH}`);
  assert.ok(cornerH < 4.5, `Expected corner ridge not to block starry sky, got ${cornerH}`);
});

test('Sasuke jumps high in low lunar gravity and lands cleanly on terrain', () => {
  const s = Lunar.createSasukeState({ x: 0, z: 6.2 });
  assert.equal(s.grounded, true);
  Lunar.stepSasukePhysics(s, { jumpPressed: true, jumpHeld: true }, 0.016);
  assert.equal(s.grounded, false);
  let maxH = s.y;
  for (let i = 0; i < 180; i++) {
    Lunar.stepSasukePhysics(s, { jumpHeld: true, moveZ: -1 }, 0.02);
    if (s.y > maxH) maxH = s.y;
  }
  assert.ok(maxH > 2.5, `Expected buoyant lunar jump > 2.5m, got ${maxH}`);
  assert.equal(s.grounded, true);
  assert.ok(Math.abs(s.y - Lunar.groundHeightAt(s.x, s.z)) < 0.01);
});

test('Sharingan toggle increases movement speed and drains/regens energy', () => {
  const s = Lunar.createSasukeState({ x: 0, z: 0 });
  assert.equal(s.sharinganActive, false);
  Lunar.toggleSasukeSharingan(s);
  assert.equal(s.sharinganActive, true);
  const beforeEnergy = s.sharinganEnergy;
  for (let i = 0; i < 30; i++) {
    Lunar.stepSasukePhysics(s, { moveZ: -1, sprint: true }, 0.03);
  }
  assert.ok(s.sharinganEnergy < beforeEnergy);
  assert.ok(s.speed > 10.5, `Sharingan sprint should exceed base run speed, got ${s.speed}`);
  Lunar.toggleSasukeSharingan(s);
  assert.equal(s.sharinganActive, false);
});

test('Katana combo cycles 1->2->3 cleanly with cooldown gating', () => {
  const s = Lunar.createSasukeState({ x: 0, z: 0 });
  assert.equal(Lunar.triggerSasukeAttack(s), true);
  assert.equal(s.comboIndex, 1);
  // Gated by cooldown
  assert.equal(Lunar.triggerSasukeAttack(s), false);
  for (let i = 0; i < 20; i++) Lunar.stepSasukePhysics(s, {}, 0.02);
  assert.equal(Lunar.triggerSasukeAttack(s), true);
  assert.equal(s.comboIndex, 2);
  for (let i = 0; i < 20; i++) Lunar.stepSasukePhysics(s, {}, 0.02);
  assert.equal(Lunar.triggerSasukeAttack(s), true);
  assert.equal(s.comboIndex, 3);
  assert.ok(s.slashFlash > 0.5);
});
