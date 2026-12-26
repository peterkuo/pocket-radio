'use strict';

// Real-time WebAudio analog FM radio synthesizer for Pocket Radio.
// Never uses silent keepalive audio; initializes strictly on user gesture,
// suspends when muted or hidden, and closes cleanly on pagehide.
const PocketRadioAudio = (() => {
  let ctx = null;
  let masterGain = null;
  let staticGain = null;
  let staticFilter = null;
  let humGain = null;
  let whistleOsc = null;
  let whistleGain = null;
  let chordGain = null;
  let chordFilter = null;
  let chordOscs = [];
  let lfoOsc = null;
  let clickBuffer = null;
  let powered = false;
  let volume = 0.72;
  let detentEnabled = true;
  let currentFreq = 88.9;
  let targetFreq = 94.3;
  let lastChordRoot = -1;

  // Warm late-night FM chord voicings (major 9th / minor 9th roots in Hz)
  const CHORD_BANK = [
    [261.63, 329.63, 392.00, 493.88, 293.66], // Cmaj9
    [293.66, 349.23, 440.00, 523.25, 329.63], // Dm9
    [220.00, 261.63, 329.63, 392.00, 246.94], // Am9
    [174.61, 220.00, 261.63, 329.63, 392.00], // Fmaj9
    [196.00, 246.94, 293.66, 349.23, 440.00], // G9sus warm
    [233.08, 293.66, 349.23, 440.00, 261.63], // Bbmaj9
    [164.81, 196.00, 246.94, 293.66, 369.99]  // Em9
  ];

  function createNoiseBuffer(audioCtx, seconds, pinkBlend) {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const out = buffer.getChannelData(0);
    // Paul Kellet refined pink noise filter
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
      out[i] = Math.max(-1, Math.min(1, pink * pinkBlend + white * (1 - pinkBlend) * 0.25));
    }
    return buffer;
  }

  function createClickBuffer(audioCtx) {
    const length = Math.floor(audioCtx.sampleRate * 0.014);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.exp(-t * 16) * (1 - Math.exp(-t * 180));
      out[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
    return buffer;
  }

  function selectChord(freq) {
    const idx = Math.abs(Math.round(freq * 10)) % CHORD_BANK.length;
    if (idx === lastChordRoot || !chordOscs.length || !ctx) return;
    lastChordRoot = idx;
    const notes = CHORD_BANK[idx];
    const now = ctx.currentTime;
    chordOscs.forEach((voice, i) => {
      const base = notes[i % notes.length];
      // Subtle vintage analog detune per oscillator
      const cents = (i % 2 === 0 ? 1 : -1) * (2.5 + i * 0.6);
      voice.osc.frequency.setTargetAtTime(base, now, 0.06);
      voice.osc.detune.setTargetAtTime(cents, now, 0.06);
    });
  }

  function ensureContext() {
    if (ctx) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    try {
      ctx = new Ctor();
    } catch {
      return false;
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // 1. Analog FM static bed (pink + soft white hiss)
    const staticBuf = createNoiseBuffer(ctx, 3.0, 0.72);
    const staticNode = ctx.createBufferSource();
    staticNode.buffer = staticBuf;
    staticNode.loop = true;
    staticFilter = ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.value = 1480;
    staticFilter.Q.value = 0.65;
    staticGain = ctx.createGain();
    staticGain.gain.value = 0.22;
    staticNode.connect(staticFilter).connect(staticGain).connect(masterGain);
    staticNode.start();

    // 2. Soft cabinet band-floor hum warmth
    const humBuf = createNoiseBuffer(ctx, 2.5, 0.96);
    const humNode = ctx.createBufferSource();
    humNode.buffer = humBuf;
    humNode.loop = true;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 135;
    humGain = ctx.createGain();
    humGain.gain.value = 0.09;
    humNode.connect(humFilter).connect(humGain).connect(masterGain);
    humNode.start();

    // 3. Gentle heterodyne tuning whistle when sweeping near target frequency
    whistleOsc = ctx.createOscillator();
    whistleOsc.type = 'sine';
    whistleOsc.frequency.value = 600;
    whistleGain = ctx.createGain();
    whistleGain.gain.value = 0;
    whistleOsc.connect(whistleGain).connect(masterGain);
    whistleOsc.start();

    // 4. Warm analog chord bed revealed on target lock
    chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.value = 340;
    chordFilter.Q.value = 1.1;
    chordGain = ctx.createGain();
    chordGain.gain.value = 0;
    chordFilter.connect(chordGain).connect(masterGain);

    // Subtle analog breathing LFO on chord filter cutoff
    lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 0.19;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 26;
    lfoOsc.connect(lfoGain).connect(chordFilter.frequency);
    lfoOsc.start();

    const voiceGains = [0.22, 0.16, 0.15, 0.13, 0.10];
    chordOscs = voiceGains.map((gVal, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      const vg = ctx.createGain();
      vg.gain.value = gVal;
      osc.connect(vg).connect(chordFilter);
      osc.start();
      return { osc, vg };
    });

    clickBuffer = createClickBuffer(ctx);
    selectChord(targetFreq);
    applyTuning(currentFreq, targetFreq, 0, true);
    return true;
  }

  function applyTuning(freq, target, velocity = 0, immediate = false) {
    currentFreq = freq;
    targetFreq = target;
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const tau = immediate ? 0.01 : 0.045;
    selectChord(targetFreq);

    const { dist, proximity } = PocketRadioCodec.signalProximity(freq, targetFreq);

    // Static shrinks smoothly to a quiet warm hiss when locked
    const staticLevel = 0.24 * (1 - proximity * 0.88) + Math.min(0.06, Math.abs(velocity) * 0.008);
    staticGain.gain.setTargetAtTime(staticLevel, now, tau);
    const filterCenter = 1280 + (1 - proximity) * 520 + Math.min(400, Math.abs(velocity) * 60);
    staticFilter.frequency.setTargetAtTime(filterCenter, now, tau);

    // Cabinet low hum stays soft and reassuring
    humGain.gain.setTargetAtTime(0.06 + proximity * 0.04, now, tau);

    // Heterodyne whistle peeks subtly in [0.06, 1.0] MHz band around target, zero-beats at exact lock
    let wGain = 0;
    let wFreq = 420;
    if (dist > 0.05 && dist < 1.05) {
      const arc = Math.sin(Math.min(1, (dist - 0.05) / 1.0) * Math.PI);
      wGain = 0.022 * arc;
      wFreq = 190 + dist * 1350;
    }
    whistleGain.gain.setTargetAtTime(wGain, now, 0.035);
    whistleOsc.frequency.setTargetAtTime(wFreq, now, 0.04);

    // Warm chord opens gently as proximity crosses 0.18
    const chordAmp = Math.max(0, (proximity - 0.18) / 0.82);
    const eased = chordAmp * chordAmp * (3 - 2 * chordAmp);
    chordGain.gain.setTargetAtTime(eased * 0.42, now, 0.08);
    chordFilter.frequency.setTargetAtTime(320 + eased * 860, now, 0.09);
  }

  function playDetent(speed = 0) {
    if (!powered || !detentEnabled || !ctx || ctx.state !== 'running' || !clickBuffer) return;
    try {
      const clickNode = ctx.createBufferSource();
      clickNode.buffer = clickBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1950 + Math.min(700, Math.abs(speed) * 140);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.value = 0.065 * volume;
      clickNode.connect(bp).connect(g).connect(ctx.destination);
      clickNode.start();
    } catch {}
  }

  async function setPowered(on) {
    const wantOn = Boolean(on);
    if (wantOn) {
      if (!ensureContext()) {
        powered = false;
        return false;
      }
      try {
        if (ctx.state === 'suspended') await ctx.resume();
      } catch {
        powered = false;
        return false;
      }
      if (ctx.state !== 'running') {
        powered = false;
        return false;
      }
      powered = true;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(volume * 0.85, now, 0.06);
      applyTuning(currentFreq, targetFreq, 0, true);
      return true;
    } else {
      powered = false;
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0, now, 0.04);
        setTimeout(() => {
          if (!powered && ctx && ctx.state === 'running') {
            ctx.suspend().catch(() => {});
          }
        }, 160);
      }
    }
    return false;
  }

  function setVolume(v) {
    volume = Math.min(1, Math.max(0, Number(v) || 0));
    if (powered && ctx && masterGain && ctx.state === 'running') {
      masterGain.gain.setTargetAtTime(volume * 0.85, ctx.currentTime, 0.04);
    }
  }

  function setDetentEnabled(flag) {
    detentEnabled = Boolean(flag);
  }

  function suspendForBackground() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(0, now, 0.03);
    ctx.suspend().catch(() => {});
  }

  function resumeFromBackground() {
    if (!powered || !ctx || document.visibilityState !== 'visible') return;
    ctx.resume().then(() => {
      if (powered && masterGain && ctx && ctx.state === 'running') {
        masterGain.gain.setTargetAtTime(volume * 0.85, ctx.currentTime, 0.08);
      }
    }).catch(() => {});
  }

  function dispose() {
    powered = false;
    if (!ctx) return;
    const old = ctx;
    ctx = null;
    masterGain = null;
    chordOscs = [];
    try { old.close().catch(() => {}); } catch {}
  }

  return {
    setPowered,
    isPowered: () => Boolean(powered && ctx && ctx.state === 'running'),
    setVolume,
    setDetentEnabled,
    updateTuning: applyTuning,
    playDetent,
    suspendForBackground,
    resumeFromBackground,
    dispose
  };
})();
