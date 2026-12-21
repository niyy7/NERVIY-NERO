const test = require('node:test');
const assert = require('node:assert/strict');
const StateObserver = require('./stateObserver');

test('isPulsingStatus returns true strictly for busy and processing', () => {
  assert.equal(StateObserver.isPulsingStatus('idle'), false);
  assert.equal(StateObserver.isPulsingStatus('speaking'), false);
  assert.equal(StateObserver.isPulsingStatus('listening'), false);
  assert.equal(StateObserver.isPulsingStatus('busy'), true);
  assert.equal(StateObserver.isPulsingStatus('processing'), true);
});

test('observer starts idle with isPulsing false and activates pulse-animation only during busy/processing', () => {
  let clock = 1000;
  const obs = StateObserver.createObserver({ now: () => clock, tickIntervalMs: 5000 });
  const history = [];
  const unsub = obs.subscribe((snap) => history.push({ status: snap.status, isPulsing: snap.isPulsing }));

  assert.equal(history[0].status, 'idle');
  assert.equal(history[0].isPulsing, false);

  const tokBusy = obs.beginRequest({ source: 'system', kind: 'busy' });
  assert.equal(obs.getSnapshot().status, 'busy');
  assert.equal(obs.getSnapshot().isPulsing, true);

  const tokProc = obs.beginRequest({ source: 'chat', kind: 'processing', agentId: 'roblox-expert' });
  assert.equal(obs.getSnapshot().status, 'processing');
  assert.equal(obs.getSnapshot().isPulsing, true);
  assert.equal(obs.getSnapshot().activeCount, 2);

  clock += 320;
  obs.endRequest(tokProc, { latencyMs: 320 });
  assert.equal(obs.getSnapshot().status, 'busy');
  assert.equal(obs.getSnapshot().isPulsing, true);
  assert.equal(obs.getSnapshot().lastLatencyMs, 320);

  clock += 80;
  obs.endRequest(tokBusy);
  assert.equal(obs.getSnapshot().status, 'idle');
  assert.equal(obs.getSnapshot().isPulsing, false);
  assert.equal(obs.getSnapshot().activeCount, 0);

  unsub();
  obs.destroy();
});

test('secondary speaking/listening modes never enable pulse-animation while idle', () => {
  const obs = StateObserver.createObserver({ tickIntervalMs: 5000 });
  obs.setSecondaryMode('speaking', 0.85);
  let snap = obs.getSnapshot();
  assert.equal(snap.status, 'idle');
  assert.equal(snap.isPulsing, false);
  assert.equal(snap.globeMode, 'speaking');

  obs.setSecondaryMode('listening', 0.7);
  snap = obs.getSnapshot();
  assert.equal(snap.status, 'idle');
  assert.equal(snap.isPulsing, false);
  assert.equal(snap.globeMode, 'listening');

  obs.destroy();
});

test('track() resets state to idle and records error when API throws', async () => {
  const obs = StateObserver.createObserver({ tickIntervalMs: 5000 });
  await assert.rejects(
    () => obs.track({ source: 'chat', kind: 'processing' }, async () => {
      assert.equal(obs.getSnapshot().status, 'processing');
      assert.equal(obs.getSnapshot().isPulsing, true);
      throw new Error('HTTP 503');
    }),
    /HTTP 503/
  );

  const snap = obs.getSnapshot();
  assert.equal(snap.status, 'idle');
  assert.equal(snap.isPulsing, false);
  assert.equal(snap.activeCount, 0);
  assert.equal(snap.lastError, 'HTTP 503');
  obs.destroy();
});
