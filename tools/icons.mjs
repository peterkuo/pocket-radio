// Original minimalist pocket FM radio artwork for Pocket Radio (MIT, TaiOne).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const dx = Math.abs(px - cx) - hx + r;
  const dy = Math.abs(py - cy) - hy + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

const C_BG = [0xf2, 0xee, 0xe5];       // warm rice paper
const C_CASE = [0xe4, 0xdd, 0xce];     // anodized matte stone
const C_CASE_EDGE = [0xc5, 0xbc, 0xa8];// subtle bevel
const C_SHADOW = [0xd9, 0xd1, 0xc0];   // soft contact shadow
const C_DIAL = [0x1f, 0x24, 0x21];     // smoked glass dial window
const C_TICK = [0xd8, 0xd0, 0xbe];     // warm cream dial marks
const C_AMBER = [0xe0, 0xa9, 0x60];    // tuned amber tick
const C_NEEDLE = [0xb8, 0x43, 0x2e];   // vermilion pointer needle
const C_KNOB_EDGE = [0xb4, 0xab, 0x99];// brushed knob bezel
const C_KNOB = [0xd8, 0xd1, 0xc3];     // aluminum knob face
const C_SLOT = [0x9f, 0x98, 0x89];     // speaker perforations

function drawPixel(u, v) {
  // Subtle warm background vignette
  let col = C_BG.slice();

  // Contact shadow under radio body
  const sdShadow = sdRoundedBox(u, v, 0.5, 0.525, 0.305, 0.365, 0.085);
  col = mix(col, C_SHADOW, (1 - smoothstep(-0.02, 0.04, sdShadow)) * 0.55);

  // Radio body
  const sdBody = sdRoundedBox(u, v, 0.5, 0.5, 0.305, 0.365, 0.085);
  const bodyMask = 1 - smoothstep(-0.006, 0.006, sdBody);
  if (bodyMask > 0) {
    let body = C_CASE.slice();
    // Gentle top-down light slope
    const grad = clamp((0.86 - v) * 0.9, 0, 1);
    body = mix(body, [0xee, 0xe8, 0xdc], grad * 0.35);
    // Border bevel
    const rim = smoothstep(-0.022, -0.004, sdBody);
    body = mix(body, C_CASE_EDGE, rim * 0.65);

    // Dark dial window (upper section)
    const sdDial = sdRoundedBox(u, v, 0.5, 0.305, 0.23, 0.095, 0.032);
    const dialMask = 1 - smoothstep(-0.005, 0.005, sdDial);
    if (dialMask > 0) {
      let dial = C_DIAL.slice();
      // Subtle top reflection
      if (v < 0.275) dial = mix(dial, [0x31, 0x38, 0x33], 0.35);
      // Scale baseline
      if (Math.abs(v - 0.335) < 0.0045 && u > 0.305 && u < 0.695) {
        dial = mix(dial, C_TICK, 0.6);
      }
      // Frequency ticks
      for (let i = 0; i <= 12; i++) {
        const tx = 0.31 + (i / 12) * 0.38;
        const isMajor = i % 3 === 0;
        const isCenter = i === 7;
        const h = isMajor ? 0.052 : 0.03;
        if (Math.abs(u - tx) < (isMajor ? 0.0065 : 0.004) && v >= 0.335 - h && v <= 0.335) {
          dial = mix(dial, isCenter ? C_AMBER : C_TICK, isMajor ? 0.92 : 0.68);
        }
      }
      // Vermilion tuning needle at ~94.3 position
      const nx = 0.532;
      if (Math.abs(u - nx) < 0.0095 && v >= 0.228 && v <= 0.376) {
        dial = C_NEEDLE.slice();
      }
      // Signal lock lamp dot on left side of dial
      const lampD = Math.hypot(u - 0.318, v - 0.252);
      if (lampD < 0.017) {
        dial = mix(dial, C_AMBER, 1 - smoothstep(0.011, 0.017, lampD));
      }
      body = mix(body, dial, dialMask);
    }

    // Minimalist horizontal speaker grille slots (middle-left)
    for (let r = 0; r < 3; r++) {
      const sy = 0.455 + r * 0.034;
      const sdSlot = sdRoundedBox(u, v, 0.5, sy, 0.21, 0.0085, 0.0085);
      const slotMask = 1 - smoothstep(-0.003, 0.003, sdSlot);
      if (slotMask > 0) body = mix(body, C_SLOT, slotMask * 0.72);
    }

    // Large machined rotary knob (lower deck)
    const kx = 0.5, ky = 0.685, kr = 0.132;
    const kd = Math.hypot(u - kx, v - ky);
    const knobOuter = 1 - smoothstep(kr - 0.005, kr + 0.005, kd);
    if (knobOuter > 0) {
      let knob = C_KNOB_EDGE.slice();
      const faceMask = 1 - smoothstep(kr - 0.022, kr - 0.014, kd);
      // Subtle radial metallic sheen
      const ang = Math.atan2(v - ky, u - kx);
      const sheen = 0.5 + 0.5 * Math.cos(ang * 2 + 1.1);
      const faceCol = mix(C_KNOB, [0xf2, 0xed, 0xe2], sheen * 0.42);
      knob = mix(knob, faceCol, faceMask);
      // Vermilion indicator notch pointing ~-55 deg
      const nAng = -1.05;
      const ndx = Math.cos(nAng), ndy = Math.sin(nAng);
      const proj = (u - kx) * ndx + (v - ky) * ndy;
      const perp = Math.abs(-(u - kx) * ndy + (v - ky) * ndx);
      if (proj > 0.035 && proj < kr - 0.022 && perp < 0.012) {
        knob = mix(knob, C_NEEDLE, 1 - smoothstep(0.008, 0.012, perp));
      }
      body = mix(body, knob, knobOuter);
    }

    col = mix(col, body, bodyMask);
  }

  return col;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const rowOff = y * (n * 3 + 1);
    raw[rowOff] = 0;
    const v = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const [r, g, b] = drawPixel(u, v);
      const off = rowOff + 1 + x * 3;
      raw[off] = clamp(Math.round(r), 0, 255);
      raw[off + 1] = clamp(Math.round(g), 0, 255);
      raw[off + 2] = clamp(Math.round(b), 0, 255);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
