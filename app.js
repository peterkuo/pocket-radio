'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'pocket-radio.language';
const OFFICIAL_URL = 'https://peterkuo.github.io/pocket-radio/';
const SVG_NS = 'http://www.w3.org/2000/svg';
const { MIN_FREQ, MAX_FREQ, DEFAULT_FREQ, MAX_MSG_LEN, MAX_HINT_LEN } = PocketRadioCodec;
const PX_PER_STEP = 14; // 140px per 1.0 MHz on the analog scale ruler
const DEG_PER_MHZ = 120; // 120 degrees of knob turn sweeps 1.0 MHz
const TOTAL_STEPS = Math.round((MAX_FREQ - MIN_FREQ) * 10);

const language = el('language');
const helpDialog = el('helpDialog');
const composeDialog = el('composeDialog');
const crashBanner = el('crashBanner');
const toastEl = el('toast');
const freqReadout = el('freqReadout');
const dialWindow = el('dialWindow');
const dialStatus = el('dialStatus');
const lockLamp = el('lockLamp');
const signalBars = [...document.querySelectorAll('#signalBars rect')];
const scaleViewport = el('scaleViewport');
const scaleTrack = el('scaleTrack');
const noteWindow = el('noteWindow');
const noteMeta = el('noteMeta');
const noteText = el('noteText');
const noteVeil = el('noteVeil');
const noteHint = el('noteHint');
const tuningKnob = el('tuningKnob');
const knobCap = el('knobCap');
const knobKnurl = el('knobKnurl');
const powerBtn = el('powerBtn');
const powerLabel = el('powerLabel');
const composeBtn = el('composeBtn');
const composeFreq = el('composeFreq');
const composeMsg = el('composeMsg');
const composeHint = el('composeHint');
const msgCount = el('msgCount');
const hintCount = el('hintCount');
const demoResetBtn = el('demoResetBtn');
const nativeShareBtn = el('nativeShareBtn');
const volumeRange = el('volumeRange');
const volumeVal = el('volumeVal');
const detentToggle = el('detentToggle');

// Error escape hatch
function showCrashBanner() {
  if (crashBanner) crashBanner.hidden = false;
}
window.addEventListener('error', showCrashBanner);
window.addEventListener('unhandledrejection', showCrashBanner);
el('crashReset').onclick = () => {
  PocketRadioCodec.resetPrefs();
  try { localStorage.removeItem(langStorageKey); } catch {}
  location.replace(location.href);
};

// State
let prefs = PocketRadioCodec.loadPrefs();
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}
let currentLang = 'en';
let currentFreq = 91.2;
let lastRoundedStep = Math.round(currentFreq * 10);
let knobAngle = 0;
let manualMuted = false;
let audioNotice = '';
let composerDirty = false;
let testedDraft = null;
let toastTimer = null;
let inertiaRaf = null;
let inertiaVel = 0;
let lastInertiaTime = 0;
let repeatTimer = null;
let repeatDelayTimer = null;
let scaleMarker = null;

let activeStation = { isDemo: true, f: DEFAULT_FREQ, m: '', h: '', invalid: false };

function t(key) {
  return messages[currentLang]?.[key] ?? messages.en[key] ?? '';
}

// Used by site.js so an update never reloads over an unsent composed note.
function isRadioComposing() {
  return Boolean(composeDialog?.open && composerDirty);
}

// Populate language selector
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, dict] of Object.entries(messages)) {
  language.add(new Option(dict.name, code));
}

function hideToast() {
  if (!toastEl) return;
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastEl.classList.remove('show', 'has-action');
  if (typeof toastEl.hidePopover === 'function') {
    try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } catch {}
  }
}

function showToast(text, { durationMs = 1800, actionLabel = '', onAction = null } = {}) {
  if (!toastEl || !text) return;
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastEl.replaceChildren();
  const span = document.createElement('span');
  span.className = 'toast-text';
  span.textContent = text;
  toastEl.appendChild(span);

  const hasAction = Boolean(actionLabel && typeof onAction === 'function');
  toastEl.classList.toggle('has-action', hasAction);
  if (hasAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.onclick = () => {
      hideToast();
      onAction();
    };
    toastEl.appendChild(btn);
  }

  if (typeof toastEl.showPopover === 'function') {
    try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } catch {}
    try { toastEl.showPopover(); } catch {}
  }
  toastEl.classList.add('show');
  toastTimer = setTimeout(hideToast, durationMs);
}

function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Draw machined radial knurling on rotary knob bezel
function buildKnobKnurl() {
  if (!knobKnurl) return;
  const frag = document.createDocumentFragment();
  const count = 48;
  for (let i = 0; i < count; i++) {
    const rad = (i / count) * Math.PI * 2;
    const x1 = 100 + Math.cos(rad) * 90;
    const y1 = 100 + Math.sin(rad) * 90;
    const x2 = 100 + Math.cos(rad) * 97;
    const y2 = 100 + Math.sin(rad) * 97;
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', x1.toFixed(1));
    line.setAttribute('y1', y1.toFixed(1));
    line.setAttribute('x2', x2.toFixed(1));
    line.setAttribute('y2', y2.toFixed(1));
    line.setAttribute('stroke', i % 4 === 0 ? '#6f695d' : '#8a8375');
    line.setAttribute('stroke-width', i % 4 === 0 ? '2' : '1.2');
    line.setAttribute('stroke-linecap', 'round');
    frag.appendChild(line);
  }
  knobKnurl.replaceChildren(frag);
}

// Draw analog FM scale track (87.5 to 108.0 MHz)
function buildScaleTrack() {
  if (!scaleTrack) return;
  const width = TOTAL_STEPS * PX_PER_STEP + 40;
  scaleTrack.setAttribute('width', String(width));
  scaleTrack.setAttribute('viewBox', `0 0 ${width} 42`);
  const frag = document.createDocumentFragment();

  for (let s = 0; s <= TOTAL_STEPS; s++) {
    const freq10 = Math.round(MIN_FREQ * 10) + s;
    const x = 20 + s * PX_PER_STEP;
    const isWhole = freq10 % 10 === 0;
    const isHalf = !isWhole && freq10 % 5 === 0;
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', String(x));
    line.setAttribute('x2', String(x));
    line.setAttribute('y1', isWhole ? '18' : isHalf ? '24' : '30');
    line.setAttribute('y2', '42');
    line.setAttribute('stroke', isWhole ? '#ede7da' : isHalf ? '#b8b3a6' : '#6c726b');
    line.setAttribute('stroke-width', isWhole ? '1.6' : '1');
    frag.appendChild(line);

    if (isWhole) {
      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', String(x));
      label.setAttribute('y', '13');
      label.setAttribute('fill', '#d9d3c5');
      label.setAttribute('font-size', '10.5');
      label.setAttribute('font-family', 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace');
      label.setAttribute('text-anchor', 'middle');
      label.textContent = String(freq10 / 10);
      frag.appendChild(label);
    }
  }

  // Subtle amber marker shown ONLY in demo mode so first-time users find 94.3 quickly
  scaleMarker = document.createElementNS(SVG_NS, 'polygon');
  const demoX = 20 + Math.round((DEFAULT_FREQ - MIN_FREQ) * 10) * PX_PER_STEP;
  scaleMarker.setAttribute('points', `${demoX},40 ${demoX - 4},33 ${demoX + 4},33`);
  scaleMarker.setAttribute('fill', '#e0a960');
  scaleMarker.setAttribute('opacity', '0.9');
  frag.appendChild(scaleMarker);

  scaleTrack.replaceChildren(frag);
}

function updateScaleOffset() {
  if (!scaleTrack || !scaleViewport) return;
  const vpW = scaleViewport.clientWidth || 280;
  const stepPos = (currentFreq - MIN_FREQ) * 10;
  const x = vpW / 2 - (20 + stepPos * PX_PER_STEP);
  scaleTrack.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
}

function parseStationFromHash() {
  const decoded = PocketRadioCodec.decodeHash(location.hash);
  if (decoded && !decoded.invalid) {
    activeStation = { isDemo: false, f: decoded.f, m: decoded.m, h: decoded.h, invalid: false };
    // Start recipient away from the secret signal so they experience tuning through static
    currentFreq = Math.abs(decoded.f - 88.9) >= 3.2 ? 88.9 : 103.7;
  } else {
    activeStation = {
      isDemo: true,
      f: DEFAULT_FREQ,
      m: '',
      h: '',
      invalid: Boolean(decoded?.invalid)
    };
    const saved = prefs.lastFreq;
    // Start slightly away from 94.3 so demo feel is immediate
    currentFreq = Math.abs(saved - DEFAULT_FREQ) >= 1.5 ? saved : 91.2;
  }
  lastRoundedStep = Math.round(currentFreq * 10);
  knobAngle = (currentFreq - MIN_FREQ) * DEG_PER_MHZ;
  if (scaleMarker) {
    scaleMarker.setAttribute('visibility', activeStation.isDemo ? 'visible' : 'hidden');
  }
}

function renderState(velocity = 0) {
  const roundedFreq = Math.round(currentFreq * 10) / 10;
  const formatted = roundedFreq.toFixed(1);
  freqReadout.textContent = formatted;
  tuningKnob.setAttribute('aria-valuenow', formatted);
  knobCap.style.transform = `rotate(${knobAngle.toFixed(2)}deg)`;
  knobKnurl.style.transform = `rotate(${knobAngle.toFixed(2)}deg)`;
  updateScaleOffset();

  const { proximity, locked } = PocketRadioCodec.signalProximity(currentFreq, activeStation.f);
  dialWindow.style.setProperty('--warmth', proximity.toFixed(3));
  dialWindow.dataset.locked = locked ? 'true' : 'false';

  // Signal lamp & 5-bar meter
  lockLamp.classList.toggle('locked', locked);
  lockLamp.classList.toggle('near', !locked && proximity > 0.25);
  const litBars = locked ? 5 : Math.max(1, Math.round(1 + proximity * 4));
  signalBars.forEach((bar, i) => {
    bar.classList.toggle('on', i < litBars && !locked);
    bar.classList.toggle('warm', i < litBars && locked);
  });

  // Status line
  if (audioNotice) {
    dialStatus.textContent = audioNotice;
  } else if (!PocketRadioAudio.isPowered()) {
    dialStatus.textContent = t('statusMuted');
  } else if (locked) {
    dialStatus.textContent = `${t('statusLocked')} · ${formatted} MHz`;
  } else if (proximity > 0.25) {
    dialStatus.textContent = t('statusNear');
  } else {
    dialStatus.textContent = t('statusStatic');
  }

  // Hidden note clarity transition
  const messageText = activeStation.isDemo ? t('demoText') : activeStation.m;
  noteText.textContent = messageText;
  if (locked) {
    noteWindow.dataset.state = 'locked';
    noteText.style.opacity = '1';
    noteText.style.filter = 'blur(0px)';
    noteVeil.style.opacity = '0';
    noteMeta.textContent = activeStation.isDemo ? t('demoMeta') : t('tunedMeta');
  } else if (proximity > 0.12) {
    const reveal = Math.max(0, (proximity - 0.12) / 0.88);
    noteWindow.dataset.state = 'emerging';
    noteText.style.opacity = (reveal * 0.92).toFixed(2);
    noteText.style.filter = `blur(${((1 - reveal) * 5.5).toFixed(2)}px)`;
    noteVeil.style.opacity = Math.max(0, 1 - reveal * 1.15).toFixed(2);
    noteMeta.textContent = activeStation.isDemo ? t('demoMeta') : t('secretMeta');
  } else {
    noteWindow.dataset.state = 'static';
    noteText.style.opacity = '0';
    noteText.style.filter = 'blur(6px)';
    noteVeil.style.opacity = '1';
    noteMeta.textContent = activeStation.isDemo ? t('demoMeta') : t('secretMeta');
  }

  // Hint line
  if (activeStation.invalid) {
    noteHint.textContent = t('invalidHashHint');
  } else if (activeStation.isDemo) {
    noteHint.textContent = t('demoHint');
  } else if (activeStation.h) {
    noteHint.textContent = `${t('secretHintPrefix')} ${activeStation.h}`;
  } else {
    noteHint.textContent = t('secretHintDefault');
  }

  // Demo exit button visible only when viewing a non-demo hidden signal
  if (demoResetBtn) {
    demoResetBtn.hidden = activeStation.isDemo;
  }

  // Power button visual state
  const isOn = PocketRadioAudio.isPowered();
  powerBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
  powerLabel.textContent = isOn ? t('powerOff') : t('powerOn');

  PocketRadioAudio.updateTuning(currentFreq, activeStation.f, velocity, false);
}

function setFrequency(nextFreq, { velocity = 0, playClick = true, save = true } = {}) {
  const clamped = Math.min(MAX_FREQ, Math.max(MIN_FREQ, nextFreq));
  currentFreq = clamped;
  knobAngle = (clamped - MIN_FREQ) * DEG_PER_MHZ;
  const roundedStep = Math.round(clamped * 10);
  if (roundedStep !== lastRoundedStep) {
    lastRoundedStep = roundedStep;
    if (playClick) {
      PocketRadioAudio.playDetent(velocity);
      if (prefs.detentClick && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(4); } catch {}
      }
    }
    if (save && activeStation.isDemo) {
      prefs = PocketRadioCodec.savePrefs({ lastFreq: roundedStep / 10 }) || prefs;
    }
  }
  renderState(velocity);
}

function stopInertia() {
  if (inertiaRaf !== null) {
    cancelAnimationFrame(inertiaRaf);
    inertiaRaf = null;
  }
  inertiaVel = 0;
}

function snapFrequencyAfterRelease() {
  const { locked } = PocketRadioCodec.signalProximity(currentFreq, activeStation.f);
  const snapped = locked
    ? activeStation.f
    : Math.round(currentFreq * 10) / 10;
  if (Math.abs(snapped - currentFreq) > 1e-6) {
    setFrequency(snapped, { velocity: 0, playClick: false, save: true });
  } else {
    renderState(0);
  }
}

function startInertia(initialMHzPerSec) {
  stopInertia();
  if (prefersReducedMotion() || Math.abs(initialMHzPerSec) < 0.25) {
    snapFrequencyAfterRelease();
    return;
  }
  inertiaVel = Math.max(-7.5, Math.min(7.5, initialMHzPerSec));
  lastInertiaTime = performance.now();
  const tick = now => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastInertiaTime) / 1000));
    lastInertiaTime = now;
    const next = currentFreq + inertiaVel * dt;
    if (next <= MIN_FREQ || next >= MAX_FREQ) {
      setFrequency(next <= MIN_FREQ ? MIN_FREQ : MAX_FREQ, { velocity: 0, playClick: true });
      stopInertia();
      snapFrequencyAfterRelease();
      return;
    }
    setFrequency(next, { velocity: inertiaVel, playClick: true });
    // Gentle analog flywheel damping
    inertiaVel *= Math.pow(0.08, dt);
    if (Math.abs(inertiaVel) < 0.12) {
      stopInertia();
      snapFrequencyAfterRelease();
      return;
    }
    inertiaRaf = requestAnimationFrame(tick);
  };
  inertiaRaf = requestAnimationFrame(tick);
}

let audioToggleSeq = 0;
async function toggleAudio(forceOn, { silentFail = false } = {}) {
  const targetOn = forceOn !== undefined ? forceOn : !PocketRadioAudio.isPowered();
  const seq = ++audioToggleSeq;
  audioNotice = '';
  if (!targetOn) {
    manualMuted = true;
    await PocketRadioAudio.setPowered(false);
    if (seq === audioToggleSeq) renderState(0);
    return;
  }
  manualMuted = false;
  const hasAudio = Boolean(window.AudioContext || window.webkitAudioContext);
  if (!hasAudio) {
    if (!silentFail) audioNotice = t('audioUnavailable');
    renderState(0);
    return;
  }
  const ok = await PocketRadioAudio.setPowered(true);
  if (seq !== audioToggleSeq) return;
  if (!ok && !silentFail) {
    audioNotice = t('audioBlocked');
  }
  renderState(0);
}

async function autoWakeAudio() {
  if (manualMuted || PocketRadioAudio.isPowered()) return;
  if (!(window.AudioContext || window.webkitAudioContext)) return;
  await toggleAudio(true, { silentFail: true });
}

// Rotary knob pointer interaction (with 12px center deadzone)
const KNOB_DEADZONE_PX = 12;
let knobDragging = false;
let knobPointerId = null;
let prevAngleRad = null;
let lastMoveTime = 0;
let smoothedVel = 0;

function pointerPolar(e) {
  const rect = tuningKnob.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = e.clientX - cx;
  const dy = e.clientY - cy;
  return { angle: Math.atan2(dy, dx), dist: Math.hypot(dx, dy) };
}

tuningKnob.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  stopInertia();
  knobDragging = true;
  knobPointerId = e.pointerId;
  const p = pointerPolar(e);
  prevAngleRad = p.dist >= KNOB_DEADZONE_PX ? p.angle : null;
  lastMoveTime = performance.now();
  smoothedVel = 0;
  tuningKnob.classList.add('dragging');
  try { tuningKnob.setPointerCapture(e.pointerId); } catch {}
  autoWakeAudio();
});

tuningKnob.addEventListener('pointermove', e => {
  if (!knobDragging || e.pointerId !== knobPointerId) return;
  const p = pointerPolar(e);
  if (p.dist < KNOB_DEADZONE_PX) return;
  if (prevAngleRad === null) {
    prevAngleRad = p.angle;
    lastMoveTime = performance.now();
    return;
  }
  let deltaRad = p.angle - prevAngleRad;
  if (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
  else if (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
  prevAngleRad = p.angle;
  const deltaDeg = deltaRad * (180 / Math.PI);
  const deltaMHz = deltaDeg / DEG_PER_MHZ;
  const now = performance.now();
  const dt = Math.max(0.008, (now - lastMoveTime) / 1000);
  lastMoveTime = now;
  const instVel = deltaMHz / dt;
  smoothedVel = smoothedVel * 0.6 + instVel * 0.4;
  setFrequency(currentFreq + deltaMHz, { velocity: smoothedVel, playClick: true });
});

function endKnobDrag(e) {
  if (!knobDragging || (e && e.pointerId !== knobPointerId)) return;
  knobDragging = false;
  prevAngleRad = null;
  tuningKnob.classList.remove('dragging');
  if (e) {
    try { tuningKnob.releasePointerCapture(e.pointerId); } catch {}
  }
  autoWakeAudio();
  const idleMs = performance.now() - lastMoveTime;
  if (idleMs < 90) startInertia(smoothedVel);
  else snapFrequencyAfterRelease();
}
tuningKnob.addEventListener('pointerup', endKnobDrag);
tuningKnob.addEventListener('pointercancel', endKnobDrag);

// Direct horizontal drag on the frequency scale ruler
let scaleDragging = false;
let scalePointerId = null;
let scaleStartX = 0;
let scaleStartFreq = 0;
let scaleLastTime = 0;
let scaleLastFreq = 0;
let scaleVel = 0;

scaleViewport.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  stopInertia();
  scaleDragging = true;
  scalePointerId = e.pointerId;
  scaleStartX = e.clientX;
  scaleStartFreq = currentFreq;
  scaleLastFreq = currentFreq;
  scaleLastTime = performance.now();
  scaleVel = 0;
  try { scaleViewport.setPointerCapture(e.pointerId); } catch {}
  autoWakeAudio();
});

scaleViewport.addEventListener('pointermove', e => {
  if (!scaleDragging || e.pointerId !== scalePointerId) return;
  const dx = e.clientX - scaleStartX;
  const deltaMHz = -(dx / PX_PER_STEP) * 0.1;
  const next = scaleStartFreq + deltaMHz;
  const now = performance.now();
  const dt = Math.max(0.008, (now - scaleLastTime) / 1000);
  scaleVel = scaleVel * 0.55 + ((next - scaleLastFreq) / dt) * 0.45;
  scaleLastFreq = next;
  scaleLastTime = now;
  setFrequency(next, { velocity: scaleVel, playClick: true });
});

function endScaleDrag(e) {
  if (!scaleDragging || (e && e.pointerId !== scalePointerId)) return;
  scaleDragging = false;
  if (e) {
    try { scaleViewport.releasePointerCapture(e.pointerId); } catch {}
  }
  autoWakeAudio();
  if (performance.now() - scaleLastTime < 90) startInertia(scaleVel);
  else snapFrequencyAfterRelease();
}
scaleViewport.addEventListener('pointerup', endScaleDrag);
scaleViewport.addEventListener('pointercancel', endScaleDrag);

// Wheel & keyboard tuning
function onWheelTune(e) {
  e.preventDefault();
  stopInertia();
  autoWakeAudio();
  const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  const dir = raw > 0 ? 1 : -1;
  const step = e.shiftKey ? 1.0 : 0.1;
  setFrequency(Math.round((currentFreq + dir * step) * 10) / 10, { velocity: dir * 1.2, playClick: true });
}
tuningKnob.addEventListener('wheel', onWheelTune, { passive: false });
scaleViewport.addEventListener('wheel', onWheelTune, { passive: false });

tuningKnob.addEventListener('keydown', e => {
  let delta = 0;
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = e.shiftKey ? 1.0 : 0.1;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = e.shiftKey ? -1.0 : -0.1;
  else if (e.key === 'PageUp') delta = 2.0;
  else if (e.key === 'PageDown') delta = -2.0;
  else if (e.key === 'Home') { e.preventDefault(); stopInertia(); setFrequency(MIN_FREQ, { playClick: true }); return; }
  else if (e.key === 'End') { e.preventDefault(); stopInertia(); setFrequency(MAX_FREQ, { playClick: true }); return; }
  else return;
  e.preventDefault();
  stopInertia();
  autoWakeAudio();
  setFrequency(Math.round((currentFreq + delta) * 10) / 10, { velocity: delta * 2, playClick: true });
});

// Fine-tune +/- buttons with press-and-hold repeat
function stopRepeat() {
  if (repeatDelayTimer) { clearTimeout(repeatDelayTimer); repeatDelayTimer = null; }
  if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
}

function bindStepButton(btn, delta) {
  const stepOnce = () => {
    stopInertia();
    setFrequency(Math.round((currentFreq + delta) * 10) / 10, { velocity: delta * 2, playClick: true });
  };
  btn.addEventListener('click', e => {
    autoWakeAudio();
    // Handle keyboard Enter/Space clicks (detail === 0) without double firing after pointerdown
    if (e.detail === 0) {
      stepOnce();
    }
  });
  btn.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stopRepeat();
    autoWakeAudio();
    stepOnce();
    repeatDelayTimer = setTimeout(() => {
      repeatTimer = setInterval(stepOnce, 95);
    }, 380);
  });
  btn.addEventListener('pointerup', stopRepeat);
  btn.addEventListener('pointercancel', stopRepeat);
  btn.addEventListener('pointerleave', stopRepeat);
}
bindStepButton(el('stepDown'), -0.1);
bindStepButton(el('stepUp'), 0.1);

// Primary action bar
powerBtn.onclick = () => toggleAudio();

// Share / Compose dialog
function getShareBaseUrl() {
  if (location.protocol === 'https:') {
    return location.origin + location.pathname;
  }
  return OFFICIAL_URL;
}

function updateComposerPreview() {
  const msg = composeMsg.value;
  const hint = composeHint.value;
  msgCount.textContent = `${msg.length} / ${MAX_MSG_LEN}`;
  hintCount.textContent = `${hint.length} / ${MAX_HINT_LEN}`;
  const validFreq = PocketRadioCodec.roundFreq(composeFreq.value);
  const trimmedMsg = PocketRadioCodec.sanitizeText(msg, MAX_MSG_LEN);
  const hasValidLink = validFreq !== null && Boolean(trimmedMsg);
  if (nativeShareBtn) {
    nativeShareBtn.hidden = !(typeof navigator.share === 'function' && hasValidLink);
  }
}

composeBtn.onclick = () => {
  if (!composerDirty) {
    if (testedDraft) {
      composeFreq.value = testedDraft.f;
      composeMsg.value = testedDraft.m;
      composeHint.value = testedDraft.h;
    } else {
      composeFreq.value = (Math.round(currentFreq * 10) / 10).toFixed(1);
      composeMsg.value = '';
      composeHint.value = '';
    }
  }
  updateComposerPreview();
  composeDialog.showModal();
};

el('useCurrentFreq').onclick = () => {
  composeFreq.value = (Math.round(currentFreq * 10) / 10).toFixed(1);
  composerDirty = true;
  updateComposerPreview();
};

for (const input of [composeFreq, composeMsg, composeHint]) {
  input.addEventListener('input', () => {
    composerDirty = true;
    updateComposerPreview();
  });
}

function validateComposer() {
  const freq = PocketRadioCodec.roundFreq(composeFreq.value);
  if (freq === null) {
    showToast(t('invalidFreq'));
    composeFreq.focus();
    return null;
  }
  const msg = PocketRadioCodec.sanitizeText(composeMsg.value, MAX_MSG_LEN);
  if (!msg) {
    showToast(t('emptyMsg'));
    composeMsg.focus();
    return null;
  }
  const hint = PocketRadioCodec.sanitizeText(composeHint.value, MAX_HINT_LEN);
  return { f: freq, m: msg, h: hint };
}

el('copyLinkBtn').onclick = async () => {
  const payload = validateComposer();
  if (!payload) return;
  const link = getShareBaseUrl() + PocketRadioCodec.encodePayload(payload);
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(link);
      copied = true;
    }
  } catch {}
  if (!copied) {
    const temp = document.createElement('textarea');
    temp.value = link;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    (composeDialog.open ? composeDialog : document.body).appendChild(temp);
    try {
      temp.focus();
      temp.select();
      copied = document.execCommand('copy');
    } catch {}
    temp.remove();
  }
  showToast(copied ? t('linkCopied') : t('copyFailed'));
};

nativeShareBtn.onclick = async () => {
  const payload = validateComposer();
  if (!payload) return;
  const link = getShareBaseUrl() + PocketRadioCodec.encodePayload(payload);
  if (typeof navigator.share !== 'function') return;
  try {
    await navigator.share({
      title: t('appName'),
      text: payload.h ? `${t('secretHintPrefix')} ${payload.h}` : t('appName'),
      url: link
    });
  } catch {
    // User cancelled or share unavailable — stay silent and let them copy manually.
  }
};

el('testTuneBtn').onclick = () => {
  const payload = validateComposer();
  if (!payload) return;
  testedDraft = { f: payload.f.toFixed(1), m: payload.m, h: payload.h };
  const hash = PocketRadioCodec.encodePayload(payload);
  try {
    if (location.protocol === 'file:') location.hash = hash;
    else history.replaceState(null, '', hash);
  } catch {}
  composerDirty = false;
  composeDialog.close();
  parseStationFromHash();
  renderState(0);
  showToast(t('loadedTest'));
};

el('demoResetBtn').onclick = () => {
  try {
    if (location.protocol === 'file:') {
      location.hash = '';
    } else {
      const url = new URL(location.href);
      url.hash = '';
      history.replaceState(null, '', url);
    }
  } catch {}
  composerDirty = false;
  testedDraft = null;
  if (composeDialog.open) composeDialog.close();
  parseStationFromHash();
  renderState(0);
  showToast(t('loadedDemo'));
};

// Help & preferences
el('help').onclick = () => helpDialog.showModal();

volumeRange.value = String(Math.round(prefs.volume * 100));
volumeVal.textContent = `${Math.round(prefs.volume * 100)}%`;
detentToggle.checked = prefs.detentClick;
PocketRadioAudio.setVolume(prefs.volume);
PocketRadioAudio.setDetentEnabled(prefs.detentClick);

volumeRange.addEventListener('input', () => {
  const pct = Number(volumeRange.value);
  volumeVal.textContent = `${pct}%`;
  const v = pct / 100;
  PocketRadioAudio.setVolume(v);
  prefs = PocketRadioCodec.savePrefs({ volume: v }) || prefs;
});

detentToggle.addEventListener('change', () => {
  PocketRadioAudio.setDetentEnabled(detentToggle.checked);
  prefs = PocketRadioCodec.savePrefs({ detentClick: detentToggle.checked }) || prefs;
});

function applyPrefsToControls() {
  volumeRange.value = String(Math.round(prefs.volume * 100));
  volumeVal.textContent = `${Math.round(prefs.volume * 100)}%`;
  detentToggle.checked = prefs.detentClick;
  PocketRadioAudio.setVolume(prefs.volume);
  PocketRadioAudio.setDetentEnabled(prefs.detentClick);
}

el('clearPrefsBtn').onclick = () => {
  const prev = { ...prefs };
  PocketRadioCodec.resetPrefs();
  prefs = PocketRadioCodec.loadPrefs();
  applyPrefsToControls();
  showToast(t('prefsReset'), {
    durationMs: 4200,
    actionLabel: t('undo'),
    onAction: () => {
      prefs = PocketRadioCodec.savePrefs(prev) || prev;
      applyPrefsToControls();
    }
  });
};

// Close dialogs on backdrop click
for (const dlg of [helpDialog, composeDialog]) {
  dlg.addEventListener('click', e => {
    if (e.target === dlg) dlg.close();
  });
}

// Global keyboard shortcut: '?' opens Help when not editing text
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === '?' && !helpDialog.open && !composeDialog.open) {
    e.preventDefault();
    helpDialog.showModal();
  }
});

// Translation
function translate() {
  const code = choice || detectLanguage(navigator.languages, navigator.language);
  currentLang = code;
  const dict = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = dict.appName;
  language.options[0].textContent = dict.auto;
  language.value = choice || 'auto';

  el('language').setAttribute('aria-label', dict.language);
  el('help').setAttribute('aria-label', dict.help);
  el('close').setAttribute('aria-label', dict.close);
  el('composeClose').setAttribute('aria-label', dict.close);
  tuningKnob.setAttribute('aria-label', dict.dialLabel || 'FM tuning dial');

  composeMsg.placeholder = dict.msgPlaceholder;
  composeHint.placeholder = dict.hintPlaceholder;

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (dict[key] !== undefined) node.textContent = dict[key];
  }

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'pocket-radio', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  renderState(0);
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

window.addEventListener('hashchange', () => {
  stopInertia();
  testedDraft = null;
  parseStationFromHash();
  renderState(0);
});

// Lifecycle: suspend audio & timers when hidden, close AudioContext on pagehide
document.addEventListener('visibilitychange', () => {
  stopRepeat();
  if (document.visibilityState === 'hidden') {
    stopInertia();
    PocketRadioAudio.suspendForBackground();
  } else {
    PocketRadioAudio.resumeFromBackground();
  }
});

window.addEventListener('pagehide', () => {
  stopRepeat();
  stopInertia();
  PocketRadioAudio.dispose();
});

window.addEventListener('blur', stopRepeat);
window.addEventListener('resize', updateScaleOffset);

// Initialize
buildKnobKnurl();
buildScaleTrack();
parseStationFromHash();
translate();
