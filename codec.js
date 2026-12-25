'use strict';

// Pure URL-fragment codec and safe browser-storage helper for Pocket Radio.
// Messages stay strictly inside the URL hash (#...) and are never uploaded.
const PocketRadioCodec = (() => {
  const MIN_FREQ = 87.5;
  const MAX_FREQ = 108.0;
  const STEP_FREQ = 0.1;
  const DEFAULT_FREQ = 94.3;
  const MAX_MSG_LEN = 200;
  const MAX_HINT_LEN = 60;
  const SCHEMA_VERSION = 1;
  const PREFS_KEY = 'pocket-radio.prefs';

  function roundFreq(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    const snapped = Math.round(num * 10) / 10;
    if (snapped < MIN_FREQ || snapped > MAX_FREQ) return null;
    return snapped;
  }

  function clampFreq(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_FREQ;
    const clamped = Math.min(MAX_FREQ, Math.max(MIN_FREQ, num));
    return Math.round(clamped * 10) / 10;
  }

  function sanitizeText(value, maxLen) {
    if (typeof value !== 'string') return '';
    return value.replace(/\r\n?/g, '\n').trim().slice(0, maxLen);
  }

  function bytesToBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === 'function'
      ? btoa(bin)
      : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToBytes(str) {
    if (typeof str !== 'string' || !str || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
    try {
      if (typeof atob === 'function') {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      }
      return new Uint8Array(Buffer.from(b64, 'base64'));
    } catch {
      return null;
    }
  }

  function encodePayload(payload) {
    const freq = clampFreq(payload?.f);
    const msg = sanitizeText(payload?.m, MAX_MSG_LEN);
    const hint = sanitizeText(payload?.h, MAX_HINT_LEN);
    const data = { f: freq, m: msg };
    if (hint) data.h = hint;
    const json = JSON.stringify(data);
    const bytes = new TextEncoder().encode(json);
    return '#r=' + bytesToBase64Url(bytes);
  }

  function decodeHash(rawHash) {
    const hash = typeof rawHash === 'string' ? rawHash.replace(/^#/, '') : '';
    if (!hash) return null;
    let params;
    try {
      params = new URLSearchParams(hash);
    } catch {
      return null;
    }
    const packed = params.get('r');
    if (packed) {
      const bytes = base64UrlToBytes(packed);
      if (!bytes) return { invalid: true };
      try {
        const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        const parsed = JSON.parse(json);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { invalid: true };
        const freq = roundFreq(parsed.f);
        const msg = sanitizeText(parsed.m, MAX_MSG_LEN);
        const hint = sanitizeText(parsed.h, MAX_HINT_LEN);
        if (freq === null || !msg) return { invalid: true };
        return { invalid: false, f: freq, m: msg, h: hint, source: 'packed' };
      } catch {
        return { invalid: true };
      }
    }
    // Plain fallback format for manual/debug links: #f=94.3&m=...&h=...
    if (params.has('f') || params.has('m')) {
      const freq = roundFreq(params.get('f'));
      const msg = sanitizeText(params.get('m') || '', MAX_MSG_LEN);
      const hint = sanitizeText(params.get('h') || '', MAX_HINT_LEN);
      if (freq === null || !msg) return { invalid: true };
      return { invalid: false, f: freq, m: msg, h: hint, source: 'plain' };
    }
    return null;
  }

  function loadPrefs() {
    const fallback = { schemaVersion: SCHEMA_VERSION, volume: 0.72, detentClick: true, lastFreq: 88.9 };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
      const volume = typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.min(1, Math.max(0, parsed.volume))
        : fallback.volume;
      const detentClick = typeof parsed.detentClick === 'boolean' ? parsed.detentClick : fallback.detentClick;
      const lastFreq = roundFreq(parsed.lastFreq) ?? fallback.lastFreq;
      return { schemaVersion: SCHEMA_VERSION, volume, detentClick, lastFreq };
    } catch {
      return fallback;
    }
  }

  function savePrefs(partial) {
    try {
      const current = loadPrefs();
      const next = {
        schemaVersion: SCHEMA_VERSION,
        volume: typeof partial?.volume === 'number' && Number.isFinite(partial.volume)
          ? Math.min(1, Math.max(0, partial.volume))
          : current.volume,
        detentClick: typeof partial?.detentClick === 'boolean' ? partial.detentClick : current.detentClick,
        lastFreq: partial?.lastFreq !== undefined ? clampFreq(partial.lastFreq) : current.lastFreq
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    } catch {
      return null;
    }
  }

  function resetPrefs() {
    try {
      localStorage.removeItem(PREFS_KEY);
    } catch {}
  }

  function signalProximity(freq, targetFreq) {
    const dist = Math.abs(freq - targetFreq);
    if (dist <= 0.12) return { dist, proximity: 1, locked: true };
    if (dist >= 2.2) return { dist, proximity: 0, locked: false };
    const t = Math.max(0, Math.min(1, 1 - (dist - 0.12) / 2.08));
    const smooth = t * t * (3 - 2 * t);
    return { dist, proximity: smooth, locked: false };
  }

  return {
    MIN_FREQ, MAX_FREQ, STEP_FREQ, DEFAULT_FREQ, MAX_MSG_LEN, MAX_HINT_LEN,
    roundFreq, clampFreq, sanitizeText, encodePayload, decodeHash,
    loadPrefs, savePrefs, resetPrefs, signalProximity
  };
})();

if (typeof module !== 'undefined') module.exports = PocketRadioCodec;
