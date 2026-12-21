(function (root) {
  const MUTE_KEY = 'nexus_space_audio_muted';
  let ctx = null;
  let masterGain = null;
  let ambienceNodes = null;
  let transitionNodes = [];
  let muted = false;
  const listeners = new Set();

  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {}

  function ensureContext() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.9;
        masterGain.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function makeNoiseBuffer(audioCtx, durationSec = 2.0) {
    const len = Math.max(1024, Math.floor(audioCtx.sampleRate * durationSec));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.2;
    }
    return buf;
  }

  function notify() {
    listeners.forEach((fn) => {
      try { fn(muted); } catch {}
    });
  }

  function isMuted() { return muted; }

  function setMuted(next) {
    muted = Boolean(next);
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
    if (ctx && masterGain && ctx.state !== 'closed') {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.04);
    }
    notify();
    return muted;
  }

  function toggleMute() {
    ensureContext();
    return setMuted(!muted);
  }

  function onMuteChange(cb) {
    if (typeof cb === 'function') listeners.add(cb);
    return () => listeners.delete(cb);
  }

  function stopTransitionAudio() {
    for (const node of transitionNodes) {
      try { node.stop?.(); } catch {}
      try { node.disconnect?.(); } catch {}
    }
    transitionNodes = [];
  }

  function track(node) {
    transitionNodes.push(node);
    return node;
  }

  function playCinematicSequence(durationSec = 9.0, mode = 'entrance') {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    stopTransitionAudio();

    const now = audioCtx.currentTime;
    const d = Math.max(3, Number(durationSec) || 9.0);

    const subOsc = track(audioCtx.createOscillator());
    const subGain = audioCtx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(mode === 'boarding' ? 42 : 48, now);
    subOsc.frequency.exponentialRampToValueAtTime(118, now + d * 0.28);
    subOsc.frequency.exponentialRampToValueAtTime(168, now + d * 0.52);
    subOsc.frequency.exponentialRampToValueAtTime(54, now + d * 0.96);
    const subLp = audioCtx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(160, now);
    subLp.frequency.exponentialRampToValueAtTime(980, now + d * 0.48);
    subLp.frequency.exponentialRampToValueAtTime(180, now + d * 0.96);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.22, now + 0.45);
    subGain.gain.setValueAtTime(0.26, now + d * 0.42);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + d);
    subOsc.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(masterGain);
    subOsc.start(now);
    subOsc.stop(now + d + 0.08);

    const noise = track(audioCtx.createBufferSource());
    noise.buffer = makeNoiseBuffer(audioCtx, 2.5);
    noise.loop = true;
    const band = audioCtx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.85;
    band.frequency.setValueAtTime(220, now);
    band.frequency.exponentialRampToValueAtTime(1450, now + d * 0.36);
    band.frequency.exponentialRampToValueAtTime(2400, now + d * 0.55);
    band.frequency.exponentialRampToValueAtTime(340, now + d * 0.94);
    const nGain = audioCtx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.28, now + d * 0.14);
    nGain.gain.linearRampToValueAtTime(0.36, now + d * 0.45);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + d);
    noise.connect(band);
    band.connect(nGain);
    nGain.connect(masterGain);
    noise.start(now);
    noise.stop(now + d + 0.08);

    const freqs = mode === 'boarding' ? [110, 164.81, 220, 329.63] : [98, 146.83, 196, 293.66];
    freqs.forEach((f, idx) => {
      const osc = track(audioCtx.createOscillator());
      const g = audioCtx.createGain();
      const flt = audioCtx.createBiquadFilter();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * (idx === 3 ? 1.06 : 1.0), now + d * 0.72);
      flt.type = 'lowpass';
      flt.frequency.value = 920;
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.065 - idx * 0.01, now + d * 0.35);
      g.gain.setValueAtTime(0.075 - idx * 0.01, now + d * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0005, now + d);
      osc.connect(flt);
      flt.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + d + 0.1);
    });

    const cueTimes = [d * 0.25, d * 0.56, d * 0.84, d * 0.92];
    const cueFreqs = [660, 880, 1046.5, 1318.5];
    cueTimes.forEach((offset, i) => {
      const osc = track(audioCtx.createOscillator());
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const t0 = now + offset;
      osc.frequency.setValueAtTime(cueFreqs[i], t0);
      if (i === 3) osc.frequency.exponentialRampToValueAtTime(1568, t0 + 0.16);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(i === 3 ? 0.11 : 0.055, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + (i === 3 ? 0.52 : 0.28));
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    });
  }

  function startOrbitAmbience() {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain || ambienceNodes) return;
    const now = audioCtx.currentTime;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.038, now + 1.8);
    const flt = audioCtx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 260;

    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55;
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41;

    osc1.connect(flt);
    osc2.connect(flt);
    flt.connect(g);
    g.connect(masterGain);
    osc1.start(now);
    osc2.start(now);
    ambienceNodes = { g, osc1, osc2, flt };
  }

  function stopOrbitAmbience() {
    if (!ambienceNodes || !ctx || ctx.state === 'closed') {
      ambienceNodes = null;
      return;
    }
    const { g, osc1, osc2 } = ambienceNodes;
    ambienceNodes = null;
    try {
      const now = ctx.currentTime;
      g.gain.setTargetAtTime(0.0001, now, 0.2);
      setTimeout(() => {
        try { osc1.stop(); osc2.stop(); } catch {}
        try { g.disconnect(); } catch {}
      }, 650);
    } catch {}
  }

  function playUiTick(kind = 'tap') {
    if (muted) return;
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    if (kind === 'lock') {
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(1260, now + 0.09);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      osc.frequency.setValueAtTime(620, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.09);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }

  function playSpaceFx(kind = 'switch') {
    if (muted) return;
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    if (kind === 'sharingan') {
      [220, 440, 880].forEach((f, idx) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(f * 0.72, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.48, now + 0.34);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.08 : 0.045, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.56);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.6);
      });
    } else if (kind === 'katana') {
      const noise = audioCtx.createBufferSource();
      noise.buffer = makeNoiseBuffer(audioCtx, 0.25);
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(4200, now + 0.14);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);
      noise.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      noise.start(now);
      noise.stop(now + 0.24);
      const ring = audioCtx.createOscillator();
      const rg = audioCtx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(1920, now);
      ring.frequency.exponentialRampToValueAtTime(980, now + 0.18);
      rg.gain.setValueAtTime(0.001, now);
      rg.gain.linearRampToValueAtTime(0.045, now + 0.015);
      rg.gain.exponentialRampToValueAtTime(0.0005, now + 0.2);
      ring.connect(rg);
      rg.connect(masterGain);
      ring.start(now);
      ring.stop(now + 0.22);
    } else if (kind === 'touchdown') {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.65);
    } else if (kind === 'jump') {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.14);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      playUiTick('tap');
    }
  }

  root.NexusSpaceAudio = {
    unlock: ensureContext,
    isMuted,
    setMuted,
    toggleMute,
    onMuteChange,
    playCinematicSequence,
    stopTransitionAudio,
    startOrbitAmbience,
    stopOrbitAmbience,
    playUiTick,
    playSpaceFx,
  };
})(typeof window !== 'undefined' ? window : this);
