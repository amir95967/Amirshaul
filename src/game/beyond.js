// The worlds behind the doors: a bridge between the stars, a sunken town, and the city of tomorrow.
import * as THREE from 'three';
import { Kit, tree, crown, each } from './kit.js';
import { breathe, air } from './mats.js';
import { LANE, HALF } from './track.js';

const PI = Math.PI;
const TAU = PI * 2;

export const PLACES = {
  space: { road: 'hull', walk: null, wide: 1, kerb: null, mark: null, ground: null, needs: ['hull', 'rock', 'paint', 'metal'], open: 1 },
  sea: { road: 'pavers', walk: null, wide: 1.2, kerb: null, mark: null, ground: 'sand', needs: ['pavers', 'sand', 'rock', 'coral', 'shikun', 'concrete', 'wood', 'paint', 'metal', 'canvas', 'bark', 'weed'] },
  future: { road: 'wet', walk: null, wide: 4.6, kerb: null, mark: null, ground: 'black', needs: ['asphalt', 'wet', 'neon', 'concrete', 'paint', 'metal', 'hull', 'bark', 'bloom'], depth: -46, mirror: 1 },
};

/* ------------------------------------------------------------- shapes -- */
const wobble = (x, y, z, s) => Math.sin(x * 2.1 + s) * Math.cos(y * 2.7 + s * 1.7) * 0.5 + Math.sin(z * 3.9 + s * 2.3 + x) * 0.28 + Math.cos(x * 6.1 - y * 5.3 + s) * 0.13 + Math.sin(y * 9.7 + z * 8.3 + s) * 0.06;
const rocks = [];
// Five rocks, each in full and in a lighter version for small ones and those far off.
function rock(n, small) {
  n = (n % 5) + (small ? 5 : 0);
  if (rocks[n]) return rocks[n];
  const g = small ? new THREE.SphereGeometry(1, 11, 8) : new THREE.SphereGeometry(1, 22, 15);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i); const k = 1 + wobble(x, y, z, (n % 5) * 5.3) * 0.36; p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals();
  rocks[n] = g;
  return g;
}
const stone = (k, r, x, y, z, s, o = {}) => k.shape('rock', rock(Math.floor(r() * 5), s < 3.6), x, y, z, { s: [s * (0.8 + r() * 0.5), s * (0.65 + r() * 0.4), s * (0.8 + r() * 0.5)], rx: r() * 6, ry: r() * 6, uv: [Math.max(1, Math.round(s * 1.1)) * 2, Math.max(1, Math.round(s * 1.1))], ...o });
// A soft beam of light: a tall card that fades at its ends.
const beam = (k, x, y, z, w, h, o) => k.shape('ray', card, x, y, z, { ...o, s: [w, h, 1] });
const card = new THREE.PlaneGeometry(1, 1);

/* ---------------------------------------------------------- the edges -- */
// What runs along both sides of the road, all the way and up to the bend.
export const RAIL = {
  space(k, s, from, to) {
    const mid = -(from + to) / 2;
    const long = to - from;
    k.box('hull', s * (HALF + 0.5), -0.1, mid, 1, 0.62, long, { c: '#aeb6bf', b: 0.05 });
    k.box('glow', s * (HALF + 0.04), 0.225, mid, 0.09, 0.03, long, { c: '#59c8ff', glow: 5, b: 0 });
    k.box('metal', s * (HALF + 0.72), 1.02, mid, 0.07, 0.07, long, { c: '#d5dade', b: 0.02 });
    k.box('metal', s * (HALF + 0.72), 0.62, mid, 0.04, 0.04, long, { c: '#8a929a', b: 0 });
    for (let d = from + 1; d < to; d += 3.4) k.box('metal', s * (HALF + 0.72), 0.6, -d, 0.07, 0.85, 0.1, { c: '#9aa2aa' });
    for (let d = from + 2; d < to; d += 10.2) k.box('glow', s * (HALF + 0.72), 1.12, -d, 0.1, 0.12, 0.22, { c: '#ffb52e', glow: 6 });
    // The bridge hangs from ribs below
    for (let d = from + 1; d < to; d += 6.8) { k.box('metal', s * (HALF - 0.6), -1.0, -d, 0.3, 1.3, 0.3, { c: '#5d656d' }); k.box('metal', s * (HALF / 2), -1.62, -d, HALF, 0.2, 0.3, { c: '#5d656d' }); }
    k.box('metal', s * (HALF - 0.6), -1.62, mid, 0.34, 0.34, long, { c: '#4c545b' });
  },
  sea(k, s, from, to) {
    let n = 0;
    for (let d = from; d < to - 0.2; d += 1.9, n += 1) {
      const q = Math.sin(n * 12.9898 + s) * 43758.5453;
      const f = q - Math.floor(q);
      const l = Math.min(1.8, to - d);
      if (f > 0.24) k.box('concrete', s * (HALF + 0.3), 0.06 + f * 0.05, -(d + l / 2), 0.55, 0.34, l - 0.06, { c: f > 0.6 ? '#8fb3a4' : '#a9c4b4', b: 0.06, rz: (f - 0.5) * 0.18, ry: (f - 0.6) * 0.1, grime: 0.3 });
      if (n % 3 === 0) k.ball('sand', s * (HALF + 0.25 + f * 0.7), -0.1, -d, 1.1 + f, 0.22 + f * 0.13, 2.2, { c: '#d9d2ae', n: 10 });
    }
  },
  future(k, s, from, to, seg) {
    const mid = -(from + to) / 2;
    const long = to - from;
    const w = 4.6;
    const c = s > 0 ? '#ff3fb4' : '#27d3ff';
    k.box('concrete', s * (HALF + 0.3 + w / 2), 0, mid, w, 0.3, long, { c: '#5b6069', b: 0.02 });
    k.box('glow', s * (HALF + 0.24), 0.1, mid, 0.1, 0.1, long, { c, glow: 6, b: 0 });
    k.box('concrete', s * (HALF + 0.3 + w + 19), -0.13 - (seg.id % 2) * 0.02, mid, 38, 0.3, long, { c: '#2c3037', b: 0 });
    for (let d = from + 2; d < to; d += 9) { k.cyl('metal', s * (HALF + 0.95), 0.62, -d, 0.07, 0.95, { c: '#2b3036', n: 10 }); k.cyl('glow', s * (HALF + 0.95), 1.12, -d, 0.075, 0.08, { c, glow: 7, n: 10 }); }
  },
};

/* ------------------------------------------------------------ scenery -- */
const CORAL = ['#ff6a4d', '#ff8fbe', '#ffb02e', '#b06bff', '#3fd6c4', '#ff4f7a', '#f2e6c8'];
function coral(k, r, x, y, z, size = 1) {
  const c = CORAL[Math.floor(r() * CORAL.length)];
  const kind = r();
  if (kind < 0.45) {
    // Branching
    for (let q = 0; q < 6; q += 1) {
      const a = r() * TAU;
      const l = (0.6 + r() * 0.7) * size;
      const e = [x + Math.cos(a) * l * 0.55, y + l * 0.8, z + Math.sin(a) * l * 0.55];
      k.tube('coral', [[x, y, z], [x + Math.cos(a) * l * 0.34, y + l * 0.35, z + Math.sin(a) * l * 0.34], e], 0.055 * size, { c, n: 5, steps: 4 });
      for (const b of [-0.7, 0.8]) k.tube('coral', [[x + Math.cos(a) * l * 0.36, y + l * 0.4, z + Math.sin(a) * l * 0.36], [x + Math.cos(a + b) * l * 0.68, y + l * (0.72 + r() * 0.3), z + Math.sin(a + b) * l * 0.68]], 0.04 * size, { c, n: 4, steps: 2 });
      k.ball('coral', ...e, 0.075 * size, 0.075 * size, 0.075 * size, { c: '#fff0dc', n: 5 });
    }
  } else if (kind < 0.7) {
    for (let q = 0; q < 5; q += 1) { const h = (0.5 + r() * 0.9) * size; const u = x + (r() - 0.5) * 0.7 * size; const v = z + (r() - 0.5) * 0.7 * size; k.cyl('coral', u, y + h / 2, v, 0.09 * size, h, { top: 0.15 * size, c, n: 8 }); k.cyl('coral', u, y + h + 0.005, v, 0.1 * size, 0.012, { c: '#2a1220', n: 8 }); }
  } else {
    k.shape('rock', rock(Math.floor(r() * 5), true), x, y + 0.2 * size, z, { s: [0.75 * size, 0.55 * size, 0.7 * size], uv: [6, 3], c });
    for (let q = 0; q < 4; q += 1) k.ball('coral', x + (r() - 0.5) * 1.3 * size, y + 0.1, z + (r() - 0.5) * 1.3 * size, 0.2 * size, 0.16 * size, 0.2 * size, { c: CORAL[Math.floor(r() * CORAL.length)], n: 7 });
  }
}
function kelp(k, r, x, z, h) {
  const n = Math.round(h * 1.5);
  const a = r() * 6;
  k.tube('bark', Array.from({ length: 5 }, (_, i) => [x + Math.sin(a + i) * 0.22 * i * 0.5, (i / 4) * h, z + Math.cos(a + i) * 0.16 * i * 0.5]), 0.035, { c: '#5b6b2c', n: 5, steps: 8 });
  for (let q = 0; q < n; q += 1) { const t = q / (n - 1); crown(k, r, x + Math.sin(a + t * 4) * 0.22 * t * 2, 0.4 + t * h, z + Math.cos(a + t * 4) * 0.16 * t * 2, 0.34, 0.42, 4, ['#ffffff', '#d5e6c0', '#fff3c0'][q % 3], 1, 1.15, 'weed'); }
}

const ADS = [['Microsoft 365', '#27d3ff'], ['ENTRA ID', '#ffc21a'], ['AWS', '#ff9a2e'], ['PowerShell', '#6aa8ff'], ['סיסטם 24/7', '#ff5bd0'], ['אמיר שאול', '#ffc21a'], ['SAP', '#7dffcf'], ['Full Stack', '#ff5bd0']];

export const SCENES = {
  // Between the stars: rings to run through, station modules, solar wings, a belt of rocks
  * space(k, r, s, from, to, deep, seg) {
    if (s > 0) for (let d = from + 18; d < Math.min(to, seg.len - 24); d += 31 + r() * 8) {
      yield;
      const c = r() < 0.5 ? '#59c8ff' : '#ff8a3a';
      k.shape('hull', new THREE.TorusGeometry(6.9, 0.42, 8, 44), 0, 2.2, -d, { c: '#c8ced4', uv: [12, 1] });
      k.shape('glow', new THREE.TorusGeometry(6.45, 0.055, 6, 60), 0, 2.2, -d, { c, glow: 6 });
      for (let q = 0; q < 8; q += 1) { const a = (q / 8) * TAU + 0.2; k.box('hull', Math.cos(a) * 7.05, 2.2 + Math.sin(a) * 7.05, -d, 1.5, 1.05, 1.5, { rz: a, c: q % 2 ? '#e8691f' : '#8f979f', b: 0.08 }); }
      for (const e of [-1, 1]) k.tube('metal', [[e * (HALF + 0.9), 0, -d], [e * 6.4, -0.4, -d]], 0.16, { c: '#777f87', n: 8, steps: 2 });
    }
    for (let d = from + 6 + r() * 8; d < to - 8; d += 25 + r() * 9) {
      yield;
      const R = 2.3 + r() * 0.9;
      const L = 11 + r() * 5;
      const x = s * (HALF + 7.5 + r() * 3 + R);
      const y = -1.2 + r() * 4.4;
      const z = -(d + L / 2);
      k.cyl('hull', x, y, z, R, L, { rx: PI / 2, n: 26, c: '#f0f2f4' });
      for (const e of [-1, 1]) { k.ball('hull', x, y, z + e * (L / 2), R, R, R * 0.55, { n: 22, c: '#d5dade' }); k.cyl('paint', x, y, z + e * (L / 2 - 0.9), R + 0.08, 0.5, { rx: PI / 2, n: 26, c: '#e8691f' }); k.cyl('metal', x, y, z + e * (L / 2 + R * 0.5), 0.8, 0.6, { rx: PI / 2, n: 18, c: '#4c545b' }); }
      for (let q = 0; q < Math.floor(L / 1.5) - 2; q += 1) if (r() < 0.8) k.box('glow', x - s * (R - 0.02), y + 0.35, z - L / 2 + 2.2 + q * 1.5, 0.1, 0.5, 0.75, { c: r() < 0.75 ? '#ffe0a8' : '#bfe4ff', glow: 2.4, b: 0.04 });
      k.box('metal', x - s * (R + 0.02), y + 0.35, z, 0.05, 0.75, L - 3, { c: '#2b3036', b: 0 });
      k.tube('hull', [[s * (HALF + 0.9), -0.1, z], [x - s * (R - 0.2), y, z]], 0.5, { c: '#b9c0c7', n: 12, steps: 2, uv: [3, 2] });
      if (r() < 0.7) {
        // Solar wings above
        const up = y + R + 1.4;
        k.cyl('metal', x, up - 0.6, z, 0.12, 2, { c: '#9aa2aa', n: 8 });
        for (const e of [-1, 1]) {
          k.box('glass', x + 0, up + 0.5, z + e * 5, 3.4, 0.07, 8.2, { rz: s * 0.5, c: '#23479a' });
          for (let q = -3; q <= 3; q += 1) k.box('metal', x, up + 0.52, z + e * 5 + q * 1.35, 3.42, 0.075, 0.05, { rz: s * 0.5, c: '#c9b36a', b: 0 });
        }
      } else {
        const up = y + R;
        k.cyl('metal', x, up + 0.9, z, 0.1, 1.9, { c: '#9aa2aa', n: 8 });
        k.shape('paint', new THREE.SphereGeometry(1.7, 24, 8, 0, TAU, 0, 0.9), x - s * 0.3, up + 1.2, z, { rz: s * 2.3, c: '#f4f5f6' });
        k.box('glow', x, up + 2, z, 0.14, 0.14, 0.14, { c: '#ff2a12', glow: 9 });
      }
    }
    for (let q = 0; q < 17; q += 1) {
      yield;
      const far = r();
      stone(k, r, s * (19 + far * 62), -24 + r() * 44, -(from + r() * (to - from)), 0.7 + far * far * 5 + r() * 1.4, { c: ['#ffffff', '#c9bdae', '#a7a9b4'][q % 3] });
    }
    for (let q = 0; q < 12; q += 1) stone(k, r, s * (HALF + 2.4 + r() * 5), -3 + r() * 9, -(from + r() * (to - from)), 0.1 + r() * 0.32);
  },

  // A town the sea has taken: housing blocks with weed on them, columns, coral, a wreck, light from above
  * sea(k, r, s, from, to, deep) {
    for (let d = from + r() * 5; d < to - 8;) {
      yield;
      const t = r();
      if (t < 0.42) {
        const w = r() < 0.5 ? 12 : 18;
        const h = (2 + Math.floor(r() * 3)) * 3;
        const x = s * (HALF + 13 + r() * 3);
        const z = -(d + w / 2);
        const o = { rz: -s * (0.03 + r() * 0.09), rx: (r() - 0.5) * 0.08 };
        k.box('shikun', x, h / 2 - 0.7, z, 11, h, w, { c: ['#78a89b', '#8fb8a2', '#6f9aa0'][Math.floor(r() * 3)], u: 6, b: 0, ...o });
        k.box('concrete', x + s * 0.2, h - 0.5, z, 11.3, 0.6, w + 0.3, { c: '#7fa093', ...o });
        for (let q = 0; q < 6; q += 1) { const cz = z + (r() - 0.5) * w; crown(k, r, x - s * 5.7, h * (0.4 + r() * 0.5), cz, 0.5, 1.3, 7, '#cfe8c0', 1, 1.2, 'weed'); }
        for (let q = 0; q < 4; q += 1) coral(k, r, x - s * (6.6 + r() * 2), -0.05, z + (r() - 0.5) * w, 1.3);
        d += w + 4;
      } else if (t < 0.74) {
        // A colonnade, half of it fallen
        const n = 4;
        for (let q = 0; q < n; q += 1) {
          const z = -(d + 2 + q * 3.6);
          const x = s * (HALF + 5 + (q % 2) * 0.2);
          const h = r() < 0.6 ? 6.2 : 1.6 + r() * 2.5;
          k.box('concrete', x, 0.15, z, 1.5, 0.5, 1.5, { c: '#b9cdbf', b: 0.05, grime: 0.3 });
          k.cyl('concrete', x, 0.4 + h / 2, z, 0.52, h, { top: 0.44, c: '#c9dacb', n: 18 });
          for (let e = 0; e < 9; e += 1) { const a = (e / 9) * TAU; k.cyl('concrete', x + Math.cos(a) * 0.48, 0.4 + h / 2, z + Math.sin(a) * 0.48, 0.07, h, { top: 0.06, c: '#dbe7d8', n: 6 }); }
          if (h > 6) { k.box('concrete', x, h + 0.6, z, 1.4, 0.4, 1.4, { c: '#c9dacb', b: 0.06 }); if (q && r() < 0.8) k.box('concrete', x, h + 1.15, z + 1.8, 1.2, 0.7, 4.4, { c: '#b7cbb9', b: 0.08, grime: 0.25 }); } else k.cyl('concrete', x - s * (1.2 + r()), 0.35, z - 1.3, 0.45, 2.4 + r() * 1.5, { rz: PI / 2, ry: r() * 3, c: '#c0d2c2', n: 16 });
          if (r() < 0.6) coral(k, r, x + s * 1.3, 0, z + 1.2, 1.1);
        }
        d += 17;
      } else if (t < 0.86) {
        // A wooden ship on its side
        const L = 17;
        const W = 5.4;
        const g = new THREE.BufferGeometry();
        const p = [];
        const uv = [];
        const N = 18;
        const M = 10;
        for (let i = 0; i <= N; i += 1) { const u = i / N; const b = Math.sin(Math.min(1, u * 1.25 + 0.06) * PI * 0.5) * (u > 0.8 ? 1 - ((u - 0.8) / 0.2) ** 2 * 0.35 : 1); for (let j = 0; j <= M; j += 1) { const a = (j / M - 0.5) * PI; p.push(Math.sin(a) * W * 0.5 * b, -Math.cos(a) * 2.9 * (0.6 + 0.4 * b) + (1 - u) ** 3 * 1.6 + 2.9, (u - 0.5) * L); uv.push(j / M * 5, u * 11); } }
        const ix = [];
        for (let i = 0; i < N; i += 1) for (let j = 0; j < M; j += 1) { if ((i * 7 + j * 5) % 23 === 3 || (i > 8 && i < 12 && j > 6 && j < 9)) continue; const a = i * (M + 1) + j; ix.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); for (const e of [[a, a + M + 1, a + 1], [a + 1, a + M + 1, a + M + 2]]) ix.push(...e); }
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
        const n = g.attributes.normal;
        for (let i = 0; i < n.count; i += 1) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 0.5) { const l = Math.hypot(p[i * 3], p[i * 3 + 1] - 2.9) || 1; n.setXYZ(i, p[i * 3] / l, (p[i * 3 + 1] - 2.9) / l, 0); }
        const x = s * (HALF + 9.5);
        const z = -(d + 9);
        const o = { rz: s * 0.5, ry: 0.22 * s, c: '#8a7a5e' };
        k.shape('wood', g, x, -0.5, z, o);
        k.tube('wood', [[x, 1.5, z], [x - s * 5.4, 9.5, z - 1]], 0.2, { c: '#7a6a50', n: 8, steps: 3 });
        k.tube('wood', [[x - s * 2.2, 6.6, z - 2.6], [x - s * 4.8, 6.2, z + 2.4]], 0.1, { c: '#7a6a50', n: 6, steps: 2 });
        k.quad('canvas', x - s * 3.4, 4.6, z + 0.2, 4.4, 3, { ry: PI / 2 - 0.3, rx: 0.2, c: '#8f9d86' });
        d += 21;
      } else d += 8;
    }
    // Close to the road: coral gardens, rocks, a forest of weed further back
    for (let d = from + 1; d < to; d += 3.3 + r() * 2.4) {
      yield;
      const x = s * (HALF + 1.5 + r() * 2.2);
      if (r() < 0.7) coral(k, r, x, -0.05, -d, 0.8 + r() * 0.7); else stone(k, r, x + s * 0.5, 0, -d, 0.4 + r() * 0.7, { c: '#8fb0a0' });
    }
    for (let d = from; d < to; d += 5 + r() * 4) { yield; kelp(k, r, s * (HALF + 4.6 + r() * 4), -d, 5 + r() * 6); }
    if (deep) for (let d = from + 8; d < to - 14; d += 21) { yield; stone(k, r, s * (HALF + 36 + r() * 12), 0, -d, 7 + r() * 5, { c: '#5f8f92', uv: [10, 5] }); }
    for (let d = from + 5; d < to; d += 17 + r() * 8) beam(k, s * (HALF + r() * 9), 9, -d, 3 + r() * 3.4, 24, { rz: 0.3, ry: (r() - 0.5) * 0.8, c: '#b9fbff', glow: 0.16 });
  },

  // The city of tomorrow at night: lit towers, signs that hang in the air, pink trees, bridges overhead
  * future(k, r, s, from, to, deep, seg) {
    const HUE = ['#ff3fb4', '#27d3ff', '#ffc21a', '#8d6bff', '#2affc0'];
    for (let d = from; d < to - 5;) {
      yield;
      const w = r() < 0.55 ? 12 : 18;
      const h = 21 + Math.floor(r() * 12) * 3;
      const x = s * (HALF + 5.6 + 6);
      const z = -(d + w / 2);
      const c = HUE[Math.floor(r() * 5)];
      k.box('neon', x, 4 + h / 2, z, 12, h, w, { u: Math.floor(r() * 8) * 1.5, v: h / 2 + Math.floor(r() * 4) * 3, b: 0, c: ['#ffffff', '#dfe8ff', '#ffe6f6'][Math.floor(r() * 3)] });
      k.box('hull', x + s * 0.5, 2, z, 11, 4, w - 1, { c: '#3a4048', b: 0.05 });
      k.box('glow', x - s * 5.15, 1.7, z, 0.06, 2.5, w - 2.4, { c: r() < 0.5 ? '#ffe2b0' : '#cfefff', glow: 1.25, b: 0 });
      for (let q = 0; q < (w - 2) / 1.5; q += 1) k.box('metal', x - s * 5.2, 1.7, z - w / 2 + 1.4 + q * 1.5, 0.1, 2.6, 0.1, { c: '#15181c', b: 0 });
      k.box('hull', x - s * 5.6, 4.1, z, 2.6, 0.3, w - 0.4, { c: '#2b3036', b: 0.05 });
      k.box('glow', x - s * 6.88, 4.1, z, 0.05, 0.14, w - 0.5, { c, glow: 6, b: 0 });
      for (const e of [-1, 1]) k.box('glow', x - s * 6.02, 4 + h / 2, z + e * (w / 2 - 0.1), 0.1, h - 1, 0.1, { c, glow: 4.5, b: 0 });
      k.box('hull', x, 4 + h + 0.8, z, 9, 1.6, w - 3, { c: '#2b3036' });
      k.cyl('metal', x, 4 + h + 5, z, 0.09, 7, { c: '#555c64', n: 6, top: 0.03 });
      k.box('glow', x, 4 + h + 8.5, z, 0.24, 0.24, 0.24, { c: '#ff2a12', glow: 9 });
      if (r() < 0.62) {
        const [text, tone] = ADS[Math.floor(r() * ADS.length)];
        const high = r() < 0.5;
        if (high) k.say({ text: [text], x: x - s * 6.4, y: 8.5 + r() * 5, z, ry: -s * (PI / 2 - 0.28), w: 8.4, h: 2.3, fg: tone, edge: tone });
        else k.say({ text: [...(/[א-ת]/.test(text) || text.length > 9 ? [text] : [text])], x: s * (HALF + 3.4), y: 5.4, z, ry: -s * 0.24, w: 4.4, h: 1.25, fg: tone, edge: tone });
        if (!high) beam(k, s * (HALF + 3.4), 2.8, z, 2.6, 5, { c: tone, glow: 0.5 });
      }
      d += w + 1.2 + r() * 3;
    }
    for (let d = from + 4; d < to; d += 26 + r() * 10) { yield; const h = 45 + r() * 34; k.box('neon', s * (HALF + 33 + r() * 6), h / 2, -d, 14, h, 16, { v: h / 2, u: Math.floor(r() * 8) * 1.5, b: 0 }); }
    for (let d = from + 3; d < to - 2; d += 12.5 + r() * 4) {
      yield;
      const x = s * (HALF + 3.1);
      k.box('hull', x, 0.42, -d, 1.5, 0.6, 2.6, { c: '#343a42', b: 0.06 });
      k.box('glow', x, 0.2, -d, 1.54, 0.05, 2.64, { c: '#ff8fd6', glow: 3.5, b: 0 });
      tree(k, r, x, 0.6, -d, { h: 2.2 + r() * 0.5, w: 1.5, tall: 1.2, tint: ['#ffffff', '#ffe6f4', '#e6d2ff'][Math.floor(r() * 3)], trunk: '#4a3a44', leaf: 'bloom' });
    }
    if (s > 0) for (let d = from + 26; d < Math.min(to, seg.len - 26); d += 44 + r() * 10) {
      yield;
      // A bridge between the towers
      const c = HUE[Math.floor(r() * 5)];
      k.box('hull', 0, 11.6, -d, 26, 0.5, 3.4, { c: '#3a4048' });
      k.box('glass', 0, 13, -d, 26, 2.3, 3, { c: '#31506a' });
      k.box('hull', 0, 14.3, -d, 26, 0.35, 3.6, { c: '#3a4048' });
      for (const e of [-1.72, 1.72]) k.box('glow', 0, 11.6, -d + e, 26, 0.12, 0.06, { c, glow: 6, b: 0 });
      k.box('glow', 0, 11.32, -d, 22, 0.04, 1.2, { c: '#dcebff', glow: 2.6, b: 0 });
    }
  },
};

/* ---------------------------------------------------------- obstacles -- */
export const BARS = {
  space: {
    // Low laser fence
    L(k, w) {
      each(w, 2.2, (x, l) => { for (const e of [-1, 1]) { k.box('hull', x + e * (l / 2 - 0.13), 0.4, 0, 0.24, 0.8, 0.42, { c: '#e3e7ea', b: 0.05 }); k.box('paint', x + e * (l / 2 - 0.13), 0.84, 0, 0.26, 0.08, 0.44, { c: '#e8691f', b: 0.03 }); } });
      for (const y of [0.2, 0.42, 0.64]) k.box('glow', 0, y, 0, w - 0.1, 0.045, 0.045, { c: '#ff2436', glow: 9, b: 0 });
      k.box('hull', 0, 0.04, 0, w, 0.08, 0.6, { c: '#5d656d' });
    },
    H(k, w) {
      for (const e of [-1, 1]) { k.box('hull', (e * w) / 2, 1.55, 0, 0.42, 3.1, 0.55, { c: '#e3e7ea', b: 0.07 }); k.box('glow', (e * w) / 2 - e * 0.215, 2, 0, 0.02, 1.7, 0.1, { c: '#ff2436', glow: 5, b: 0 }); }
      k.box('hull', 0, 3, 0, w + 0.4, 0.42, 0.6, { c: '#c8ced4', b: 0.07 });
      k.box('paint', 0, 3, 0.31, w - 0.4, 0.2, 0.02, { c: '#e8691f', b: 0 });
      for (const y of [1.3, 1.56, 1.82, 2.08, 2.34, 2.6]) k.box('glow', 0, y, 0, w - 0.3, y < 1.4 ? 0.07 : 0.045, 0.05, { c: '#ff2436', glow: 9, b: 0 });
    },
    // A rock that came down on the bridge
    B(k) {
      k.shape('rock', rock(2), 0, 0.92, 0, { s: [1.02, 1.05, 0.95], ry: 0.7, uv: [4, 2], c: '#8a7f78' });
      for (const [x, y, z, l, a] of [[-0.3, 1.25, 0.86, 0.7, 0.7], [0.34, 0.85, 0.94, 0.8, -0.5], [0, 0.6, 0.98, 0.6, 0.2], [-0.45, 0.72, 0.9, 0.5, -1.1], [0.2, 1.5, 0.7, 0.5, 1]]) k.box('glow', x, y, z, l, 0.045, 0.1, { rz: a, c: '#ff5a10', glow: 8, b: 0 });
      for (let q = 0; q < 9; q += 1) { const a = (q / 9) * TAU; k.shape('rock', rock(q, true), Math.cos(a) * 1.05, 0.08, Math.sin(a) * 1.05, { s: [0.2, 0.14, 0.18], ry: a, c: '#6f6660' }); }
    },
  },
  sea: {
    // A reef across the street, with urchins on it
    L(k, w) {
      const r = (() => { let a = 5; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
      each(w, 1.1, (x, l, q) => { k.shape('rock', rock(q, true), x, 0.1, 0, { s: [0.72, 0.42, 0.55], ry: q * 2, uv: [3, 2], c: '#9ab8a8' }); if (q % 2) coral(k, r, x, 0.28, 0.1, 0.5); else { k.ball('rubber', x, 0.52, 0.1, 0.13, 0.13, 0.13, { c: '#1d1230', n: 10 }); for (let e = 0; e < 22; e += 1) { const a = e * 2.4; const f = 1 - (2 * (e + 0.5)) / 30; const u = Math.sqrt(Math.max(0, 1 - f * f)); k.tube('rubber', [[x, 0.52, 0.1], [x + Math.cos(a) * u * 0.33, 0.52 + f * 0.33, 0.1 + Math.sin(a) * u * 0.33]], 0.012, { c: '#3b1f63', n: 4, steps: 1 }); } } });
    },
    // Jellyfish hanging from a net
    H(k, w) {
      k.tube('canvas', Array.from({ length: 9 }, (_, i) => [-w / 2 + (i / 8) * w, 2.95 + Math.sin(i * 1.3) * 0.08, 0]), 0.045, { c: '#d9c7a1', n: 6, steps: 24 });
      each(w, 0.95, (x, l, q) => k.ball('gloss', x, 3, 0, 0.17, 0.14, 0.17, { c: q % 2 ? '#e8541f' : '#f4f1ea', n: 12 }));
      for (const e of [-1, 1]) { k.cyl('bark', (e * w) / 2, 1.5, 0, 0.09, 3, { c: '#6b7a58', n: 8 }); k.shape('rock', rock(1), (e * w) / 2, 0.1, 0, { s: [0.34, 0.26, 0.34], c: '#8fb0a0' }); }
      each(w, 2.1, (x, l, q) => {
        const c = ['#ff8fd0', '#b48bff', '#7fe6ff'][q % 3];
        k.shape('jelly', new THREE.SphereGeometry(1, 22, 10, 0, TAU, 0, PI * 0.55), x, 1.95, 0, { s: [0.78, 0.7, 0.62], c, glow: 1.3 });
        k.ball('glow', x, 2.05, 0, 0.3, 0.22, 0.26, { c, glow: 1.5, n: 12 });
        for (let e = 0; e < 11; e += 1) { const a = (e / 11) * TAU; const u = Math.cos(a) * 0.62; const v = Math.sin(a) * 0.48; k.tube('jelly', [[x + u, 1.85, v], [x + u * 0.9 + 0.05, 1.62, v], [x + u * 0.95 - 0.04, 1.42, v], [x + u * 0.85, 1.22, v]], 0.026, { c, glow: 1.7, n: 5, steps: 7 }); }
      });
      k.box('glow', 0, 1.24, 0, w, 0.025, 0.04, { c: '#ff5a7a', glow: 4, b: 0 });
    },
    // An old mine on its chain
    B(k) {
      k.ball('metal', 0, 1.15, 0, 0.82, 0.82, 0.82, { c: '#5b4a40', n: 26 });
      k.cyl('metal', 0, 1.15, 0, 0.84, 0.12, { c: '#44382f', n: 26 });
      for (let q = 0; q < 16; q += 1) { const f = 1 - (2 * (q + 0.5)) / 16; const a = q * 2.4; const u = Math.sqrt(1 - f * f); k.tube('metal', [[Math.cos(a) * u * 0.78, 1.15 + f * 0.78, Math.sin(a) * u * 0.78], [Math.cos(a) * u * 1.03, 1.15 + f * 1.03, Math.sin(a) * u * 1.03]], 0.062, { c: '#7a6250', n: 8, steps: 1 }); k.ball('metal', Math.cos(a) * u * 1.03, 1.15 + f * 1.03, Math.sin(a) * u * 1.03, 0.08, 0.08, 0.08, { c: '#8d2a1c', n: 8 }); }
      for (let q = 0; q < 3; q += 1) k.shape('metal', new THREE.TorusGeometry(0.08, 0.024, 6, 12), 0, 0.3 - q * 0.12, 0, { ry: q % 2 ? PI / 2 : 0, s: [0.8, 1.2, 1], c: '#6b5a4e' });
      k.box('concrete', 0, 0.08, 0, 1.1, 0.3, 1.1, { c: '#8fae9f', b: 0.06 });
      k.box('glow', 0, 1.32, 0.8, 0.14, 0.14, 0.08, { c: '#ff2a12', glow: 9 });
    },
  },
  future: {
    text: ['H', 'אין כניסה לרובוטים', 2.16, 0.08, 5.6, 0.7, 2.4],
    L(k, w) {
      each(w, 2.2, (x, l, q) => {
        const c = q % 2 ? '#27d3ff' : '#ff3fb4';
        k.box('gloss', x, 0.36, 0, l - 0.12, 0.42, 0.62, { c: '#1a1d22', b: 0.12 });
        k.box('gloss', x, 0.6, -0.04, l - 0.4, 0.18, 0.44, { c: '#e9ecef', b: 0.08 });
        k.box('glow', x, 0.36, 0.315, l - 0.34, 0.07, 0.02, { c, glow: 8, b: 0 });
        k.box('glow', x, 0.08, 0, l - 0.3, 0.03, 0.4, { c, glow: 3, b: 0 });
        for (const e of [-1, 1]) k.box('glow', x + e * (l / 2 - 0.3), 0.72, 0.1, 0.1, 0.05, 0.1, { c: '#ffb400', glow: 8, b: 0 });
      });
    },
    H(k, w) {
      for (const e of [-1, 1]) { k.box('gloss', (e * w) / 2, 1.5, 0, 0.26, 3, 0.4, { c: '#1a1d22', b: 0.08 }); k.box('glow', (e * w) / 2, 1.5, 0.205, 0.06, 2.8, 0.02, { c: '#ff3fb4', glow: 7, b: 0 }); }
      k.box('gloss', 0, 2.9, 0, w, 0.24, 0.34, { c: '#1a1d22', b: 0.06 });
      k.quad('jelly', 0, 2.15, 0.03, w - 0.3, 1.2, { c: '#ff3fb4', glow: 0.5 });
      for (const y of [1.5, 2.77]) k.box('glow', 0, y, 0.03, w - 0.3, 0.035, 0.03, { c: '#ff3fb4', glow: 7, b: 0 });
      k.box('glow', 0, 1.26, 0, w - 0.2, 0.05, 0.12, { c: '#ff2436', glow: 9, b: 0 });
    },
    // A patrol robot that does not move aside: tracks, a square chest, one long eye and a light bar
    B(k) {
      for (const e of [-1, 1]) { k.box('rubber', e * 0.62, 0.3, 0, 0.42, 0.6, 1.25, { c: '#121316', b: 0.2 }); for (let q = -2; q <= 2; q += 1) k.box('rubber', e * 0.62, 0.3, q * 0.26, 0.46, 0.64, 0.07, { c: '#26282d', b: 0.02 }); k.box('gloss', e * 0.62, 0.66, 0, 0.46, 0.1, 1.0, { c: '#f0b400', b: 0.04 }); }
      k.box('metal', 0, 0.62, 0, 0.9, 0.3, 0.7, { c: '#33383f', b: 0.05 });
      k.box('gloss', 0, 1.28, 0, 1.5, 1.02, 0.86, { c: '#f0b400', b: 0.14 });
      k.box('gloss', 0, 1.3, 0.4, 1.02, 0.66, 0.12, { c: '#15171b', b: 0.05 });
      for (let q = 0; q < 3; q += 1) k.box('glow', -0.3 + q * 0.3, 1.16, 0.465, 0.18, 0.06, 0.01, { c: ['#27d3ff', '#27d3ff', '#ff3fb4'][q], glow: 6, b: 0 });
      k.box('glow', 0, 1.42, 0.465, 0.8, 0.09, 0.01, { c: '#ff3fb4', glow: 4, b: 0 });
      for (const e of [-1, 1]) { k.box('gloss', e * 0.93, 1.42, 0, 0.32, 0.42, 0.5, { c: '#15171b', b: 0.08 }); k.box('gloss', e * 0.95, 0.98, 0.2, 0.22, 0.62, 0.26, { rx: -0.5, c: '#f0b400', b: 0.06 }); }
      k.cyl('metal', 0, 1.86, 0, 0.16, 0.2, { c: '#33383f', n: 14 });
      k.box('gloss', 0, 2.1, 0, 0.98, 0.4, 0.62, { c: '#15171b', b: 0.1 });
      k.box('glow', 0, 2.11, 0.312, 0.78, 0.11, 0.02, { c: '#ff2a3c', glow: 8, b: 0.02 });
      k.box('glow', -0.2, 2.37, 0, 0.34, 0.12, 0.2, { c: '#ff2a3c', glow: 5, b: 0.03 }); k.box('glow', 0.2, 2.37, 0, 0.34, 0.12, 0.2, { c: '#2a7dff', glow: 6, b: 0.03 });
    },
  },
};

/* --------------------------------------------------- things that move -- */
const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const e3 = new THREE.Euler(0, 0, 0, 'YXZ');
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const glassy = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n, e; void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying vec3 n, e; void main(){ float r = pow(1. - abs(dot(normalize(n), normalize(e))), 2.); float s = pow(max(dot(reflect(-normalize(e), normalize(n)), normalize(vec3(-.4, .8, .4))), 0.), 30.); gl_FragColor = vec4(vec3(.6, .95, 1.) * r * .9 + s * 1.5, 1.); }',
});
// Bends like a fish: the further back, the more it swings.
function wag(m, much) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float q = clamp(.35 - transformed.z, 0., 3.); transformed.x += sin(uTime * ${much[0].toFixed(2)} + float(gl_InstanceID) * 1.7 - q * ${much[1].toFixed(2)}) * q * q * ${much[2].toFixed(2)}; }`); };
  m.customProgramCacheKey = () => `wag${much}`;
  return m;
}

export class Life {
  constructor(scene, level) {
    this.scene = scene;
    this.k = [0.35, 0.7, 1][level];
    this.id = '';
    this.sets = new Map();
    this.air = [];
    this.at = new THREE.Vector3();
  }

  make(id) {
    if (this.sets.has(id)) return this.sets.get(id);
    const out = { all: [], items: [] };
    const add = (geo, m, n) => { const i = new THREE.InstancedMesh(geo, m, n); i.frustumCulled = false; i.count = n; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); out.all.push(i); return i; };
    const plain = (o) => breathe(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
    const lit = () => breathe(new THREE.MeshBasicMaterial({ vertexColors: true }));
    if (id === 'sea') {
      const fish = (c, c2, tall) => {
        const k = new Kit();
        // A body that narrows towards the tail, with bands
        const b = new THREE.SphereGeometry(1, 10, 12);
        b.rotateX(PI / 2);
        const q = b.attributes.position;
        for (let i = 0; i < q.count; i += 1) { const z = q.getZ(i); const f = z > 0 ? 1 : 1 - Math.abs(z) ** 1.6 * 0.72; q.setXYZ(i, q.getX(i) * 0.058 * f, q.getY(i) * 0.125 * tall * f, z * 0.27); }
        b.computeVertexNormals();
        k.shape('gloss', b, 0, 0, 0, { c });
        const a = k.part('gloss');
        const [x1, y1, z1] = new THREE.Color(c2).toArray();
        for (let i = 0; i < a.p.length / 3; i += 1) { const z = a.p[i * 3 + 2]; if ((z > 0.07 && z < 0.13) || (z > -0.1 && z < -0.03)) { a.c[i * 3] = x1; a.c[i * 3 + 1] = y1; a.c[i * 3 + 2] = z1; } }
        const t = new THREE.BufferGeometry();
        t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.22, 0, 0.17, -0.46, 0, 0, -0.37, 0, 0, -0.22, 0, 0, -0.37, 0, -0.17, -0.46, 0, 0.08 * tall, 0.1, 0, 0.2 * tall, -0.08, 0, 0.06 * tall, -0.18], 3));
        t.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 27 }, (_, i) => (i % 3 === 0 ? 1 : 0)), 3));
        k.shape('gloss', t, 0, 0, 0, { c: c2 });
        for (const s of [-1, 1]) k.ball('gloss', s * 0.043, 0.03, 0.17, 0.016, 0.02, 0.02, { c: '#0a0a0a', n: 6 });
        return k.geometry('gloss');
      };
      const kinds = [['#ff8a1f', '#fff4e6', 1], ['#2f8dff', '#ffd21f', 1.15], ['#d7e6ea', '#8fb4c4', 0.7]];
      kinds.forEach(([a, b, t], n) => {
        const per = Math.round([16, 16, 40][n] * this.k);
        const m = add(fish(a, b, t), wag(plain({ roughness: 0.35, side: THREE.DoubleSide }), [11, 6, 0.9]), per * 2);
        for (let g = 0; g < 2; g += 1) out.items.push({ kind: 'school', m, from: g * per, n: per, s: n === 2 ? 0.8 : 1, off: Array.from({ length: per }, (_, i) => [Math.sin(i * 12.9) * 1.9, Math.sin(i * 78.2) * 0.9, Math.cos(i * 37.7) * 2.6, i * 1.3]), p: new THREE.Vector3(9e3, 0, 0), h: 0, v: 1.6 + n * 0.5 });
      });
      // A whale that goes the same way for a while
      const w = new Kit();
      const g = new THREE.SphereGeometry(1, 34, 20);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i += 1) { const z = p.getZ(i); const t = (1 - z) / 2; const f = t < 0.42 ? 1 : 1 - ((t - 0.42) / 0.58) ** 1.5 * 0.9; p.setXYZ(i, p.getX(i) * 2 * f, p.getY(i) * (p.getY(i) < 0 ? 1.7 : 1.5) * f + (t > 0.5 ? (t - 0.5) * 0.9 : 0), z * 7); }
      g.computeVertexNormals();
      w.shape('gloss', g, 0, 0, 0, { c: '#3d5f7a' });
      w.ball('gloss', 0, -0.62, 2.6, 1.75, 1.12, 3.8, { c: '#c6d6da', n: 20 });
      for (const s of [-1, 1]) { w.ball('gloss', s * 2.7, -0.9, 2, 1.7, 0.14, 0.62, { rz: -s * 0.45, ry: s * 0.5, c: '#35546d', n: 14 }); w.ball('gloss', s * 1.25, 0.5, -7.2, 1.4, 0.13, 0.62, { ry: s * 0.45, c: '#35546d', n: 14 }); w.ball('gloss', s * 1.72, 0.1, 4.4, 0.12, 0.12, 0.12, { c: '#050505', n: 8 }); }
      w.ball('gloss', 0, 1.5, -2.4, 0.14, 0.6, 0.8, { c: '#35546d', n: 10 });
      const slow = plain({ roughness: 0.55 });
      const base = slow.onBeforeCompile;
      slow.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float q = max(0., 1. - transformed.z); transformed.y += sin(uTime * 1.5 - q * .32) * q * q * .026; }'); };
      slow.customProgramCacheKey = () => 'whale';
      out.items.push({ kind: 'whale', m: add(w.geometry('gloss'), slow, 1), t: 6 });
      out.bubbles = add(new THREE.IcosahedronGeometry(1, 2), glassy, Math.round(70 * this.k));
      out.bubbles.count = 0;
    }
    if (id === 'space') {
      const k = new Kit();
      k.ball('gloss', 0, 0, 0, 1, 1, 1, { c: '#ffffff', n: 6 });
      const m = lit();
      m.color.setRGB(4, 4.6, 6);
      out.items.push({ kind: 'shoot', m: add(k.geometry('gloss'), m, 5), list: Array.from({ length: 5 }, (_, i) => ({ t: i * 1.7, p: new THREE.Vector3(), v: new THREE.Vector3() })) });
      // A ship that overtakes now and then
      const s = new Kit();
      s.ball('gloss', 0, 0, 0.6, 0.95, 0.62, 4.2, { c: '#e6eaee', n: 26 });
      s.ball('gloss', 0, 0.42, 1.9, 0.55, 0.42, 1.25, { c: '#142235', n: 18 });
      for (const e of [-1, 1]) { s.box('gloss', e * 2.1, -0.1, -1.3, 3, 0.12, 1.9, { ry: e * 0.42, rz: -e * 0.1, c: '#e8691f', b: 0.05 }); s.cyl('gloss', e * 1.25, -0.05, -1.9, 0.42, 2.8, { rx: PI / 2, c: '#c3cad0', n: 18 }); s.box('gloss', e * 3.35, 0.35, -1.9, 0.1, 1.1, 1.3, { c: '#e6eaee', b: 0.04 }); }
      const fire = new Kit();
      for (const e of [-1, 1]) { fire.cyl('glow', e * 1.25, -0.05, -3.35, 0.36, 0.12, { rx: PI / 2, c: '#7fd0ff', glow: 12, n: 16 }); fire.ball('glow', e * 1.25, -0.05, -4.3, 0.22, 0.22, 1.2, { c: '#59a8ff', glow: 6, n: 10 }); }
      out.items.push({ kind: 'ship', m: add(s.geometry('gloss'), plain({ roughness: 0.3, metalness: 0.2 }), 1), m2: add(fire.geometry('glow'), lit(), 1), t: 3 });
    }
    if (id === 'future') {
      const n = Math.round(30 * this.k);
      const k = new Kit();
      k.box('gloss', 0, 0, 0, 1.9, 0.5, 4.2, { c: '#ffffff', b: 0.24 });
      k.ball('gloss', 0, 0.3, 0.1, 0.82, 0.42, 1.45, { c: '#10161e', n: 18 });
      const l = new Kit();
      for (const e of [-1, 1]) { l.box('glow', e * 0.7, 0.02, 2.08, 0.4, 0.12, 0.08, { c: '#ffffff', glow: 9, b: 0.02 }); l.box('glow', e * 0.7, 0.06, -2.08, 0.42, 0.12, 0.08, { c: '#ff1f2e', glow: 9, b: 0.02 }); }
      l.box('glow', 0, -0.28, 0, 1.3, 0.04, 3.2, { c: '#27d3ff', glow: 3.5, b: 0 });
      const cars = add(k.geometry('gloss'), plain({ roughness: 0.22, metalness: 0.4 }), n);
      const tones = ['#ffc21a', '#d9dee3', '#2b3036', '#ff3fb4', '#27a3d3', '#8d6bff'];
      for (let i = 0; i < n; i += 1) cars.setColorAt(i, new THREE.Color(tones[i % 6]));
      out.items.push({ kind: 'cars', m: cars, m2: add(l.geometry('glow'), lit(), n), list: Array.from({ length: n }, (_, i) => ({ p: new THREE.Vector3(9e3, 0, 0), h: 0, v: 14 + (i % 5) * 4, up: i })) });
    }
    this.sets.set(id, out);
    out.all.forEach((m) => { m.visible = false; this.scene.add(m); });
    return out;
  }

  enter(id) {
    if (id === this.id) return;
    this.sets.get(this.id)?.all.forEach((m) => { m.visible = false; });
    this.id = id;
    this.air.length = 0;
    if (!PLACES[id]) return;
    const s = this.make(id);
    s.all.forEach((m) => { m.visible = true; });
    for (const it of s.items) { it.p?.set(9e3, 0, 0); it.list?.forEach((c) => c.p.set(9e3, 0, 0)); if (it.kind === 'ship') it.t = 4; if (it.kind === 'whale') it.t = 9; }
  }

  breath(x, y, z, n = 1, size = 1) { if (this.id !== 'sea') return; for (let i = 0; i < n; i += 1) { if (this.air.length >= this.sets.get('sea').bubbles.instanceMatrix.count) this.air.shift(); this.air.push({ x: x + (Math.random() - 0.5) * 0.24, y, z: z + (Math.random() - 0.5) * 0.24, s: (0.02 + Math.random() * 0.055) * size, t: 0, w: Math.random() * 6 }); } }

  // x, z: where he is; yaw: which way the road goes
  step(dt, x, z, yaw, t) {
    const set = this.sets.get(this.id);
    if (!set || !PLACES[this.id]) return;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const put = (m, i, p, h, pitch, s, roll = 0) => { m.setMatrixAt(i, m4.compose(p, q4.setFromEuler(e3.set(pitch, h, roll)), s)); };
    const rnd = Math.random;
    for (const it of set.items) {
      if (it.kind === 'school') {
        const ahead = (it.p.x - x) * fx + (it.p.z - z) * fz;
        if (ahead < -9 || Math.hypot(it.p.x - x, it.p.z - z) > 85) {
          const side = rnd() < 0.5 ? -1 : 1;
          const f = 34 + rnd() * 34;
          const w = side * (3.5 + rnd() * 8);
          it.p.set(x + fx * f + rx * w, 1.6 + rnd() * 4.4, z + fz * f + rz * w);
          it.h = yaw + (rnd() < 0.6 ? PI : 0) + (rnd() - 0.5) * 1.2;
        }
        it.p.x += Math.sin(it.h) * it.v * dt; it.p.z += Math.cos(it.h) * it.v * dt;
        s3.setScalar(it.s);
        const c = Math.cos(it.h);
        const s = Math.sin(it.h);
        it.off.forEach(([a, b, d, f], i) => {
          const u = a + Math.sin(t * 0.7 + f) * 0.4;
          const v = d + Math.cos(t * 0.6 + f * 2) * 0.5;
          p3.set(it.p.x + u * c + v * s, Math.max(0.5, it.p.y + b + Math.sin(t + f) * 0.2), it.p.z - u * s + v * c);
          put(it.m, it.from + i, p3, it.h + Math.sin(t * 0.8 + f) * 0.2, 0, s3);
        });
        it.m.instanceMatrix.needsUpdate = true;
      } else if (it.kind === 'whale') {
        it.t -= dt;
        if (it.t < -26) it.t = 10 + rnd() * 12;
        if (it.t < 0 && !it.on) { it.on = true; it.s = rnd() < 0.5 ? -1 : 1; it.f = -30; }
        if (it.t > 0) it.on = false;
        it.m.visible = !!it.on;
        if (!it.on) continue;
        // It swims beside the road and slowly falls back
        const f = 30 - (-it.t) * 2.1;
        const w = it.s * (8 + Math.sin(-it.t * 0.2) * 1.5);
        const rise = Math.min(1, -it.t / 4);
        p3.set(x + fx * f + rx * w, 7.5 + rise * 2.6 + Math.sin(t * 0.4), z + fz * f + rz * w);
        put(it.m, 0, p3, yaw + PI + it.s * 0.16, -0.06 + Math.sin(t * 0.4) * 0.04, s3.setScalar(1));
        it.m.instanceMatrix.needsUpdate = true;
      } else if (it.kind === 'shoot') {
        it.list.forEach((c, i) => {
          c.t -= dt;
          if (c.t < 0) { c.t = 1.6 + rnd() * 4; const w = (rnd() - 0.5) * 150; c.p.set(x + fx * 130 + rx * w, 35 + rnd() * 45, z + fz * 130 + rz * w); const a = rnd() < 0.5 ? -1 : 1; c.v.set(rx * a * 70 - fx * 14, -22 - rnd() * 14, rz * a * 70 - fz * 14); c.l = 0; }
          c.l += dt;
          c.p.addScaledVector(c.v, dt);
          const k = Math.max(0, 1 - c.l / 1.1);
          s3.set(0.1 * k, 0.1 * k, 5 * k + 0.001);
          m4.lookAt(p3.set(0, 0, 0), c.v, s3.clone().set(0, 1, 0));
          q4.setFromRotationMatrix(m4);
          it.m.setMatrixAt(i, m4.compose(c.p, q4, s3));
        });
        it.m.instanceMatrix.needsUpdate = true;
      } else if (it.kind === 'ship') {
        it.t -= dt;
        if (it.t < 0 && !it.on) { it.on = true; it.f = -26; it.s = rnd() < 0.5 ? -1 : 1; it.y = 6.5 + rnd() * 3; }
        it.m.visible = !!it.on; it.m2.visible = !!it.on;
        if (!it.on) continue;
        it.f += dt * (16 + Math.max(0, it.f) * 0.7);
        const w = it.s * (3.2 + it.f * 0.12);
        p3.set(x + fx * it.f + rx * w, it.y + it.f * 0.1, z + fz * it.f + rz * w);
        for (const m of [it.m, it.m2]) { put(m, 0, p3, yaw + PI - it.s * 0.1, -0.08, s3.setScalar(1), it.s * 0.3 + Math.sin(t) * 0.08); m.instanceMatrix.needsUpdate = true; }
        if (it.f > 150) { it.on = false; it.t = 9 + rnd() * 9; }
      } else if (it.kind === 'cars') {
        it.list.forEach((c, i) => {
          const dx = c.p.x - x;
          const dz = c.p.z - z;
          if (Math.hypot(dx, dz) > 125) {
            const first = dx > 5e3;
            const come = c.up % 2;
            const f = first ? -60 + rnd() * 170 : come ? 115 : -40 - rnd() * 50;
            const w = (come ? -1 : 1) * (1.6 + (c.up % 4) * 1.5);
            c.p.set(x + fx * f + rx * w, 8.2 + (c.up % 3) * 1.7 + (c.up % 7 === 0 ? 9 : 0), z + fz * f + rz * w);
            c.h = yaw + (come ? 0 : PI);
            c.w = come ? c.v : c.v + 20;
          }
          c.p.x += Math.sin(c.h) * c.w * dt; c.p.z += Math.cos(c.h) * c.w * dt;
          p3.copy(c.p);
          p3.y += Math.sin(t * 1.3 + i) * 0.12;
          put(it.m, i, p3, c.h, 0, s3.setScalar(0.92));
          put(it.m2, i, p3, c.h, 0, s3);
        });
        it.m.instanceMatrix.needsUpdate = true;
        it.m2.instanceMatrix.needsUpdate = true;
      }
    }
    if (set.bubbles) {
      let n = 0;
      for (let i = this.air.length - 1; i >= 0; i -= 1) {
        const b = this.air[i];
        b.t += dt;
        b.y += dt * (1.1 + b.s * 12);
        if (b.y > 11 || b.t > 6) { this.air.splice(i, 1); continue; }
        const g = b.s * (1 + b.t * 0.35);
        m4.compose(p3.set(b.x + Math.sin(b.t * 5 + b.w) * 0.09, b.y, b.z + Math.cos(b.t * 4 + b.w) * 0.09), q4.identity(), s3.setScalar(g));
        set.bubbles.setMatrixAt(n, m4);
        n += 1;
      }
      set.bubbles.count = n;
      set.bubbles.instanceMatrix.needsUpdate = true;
      air.uSea.value > 0.5 && Math.random() < dt * 5 && this.breath(x + fx * (8 + rnd() * 25) + rx * (rnd() < 0.5 ? -1 : 1) * (4.4 + rnd() * 3), 0.1, z + fz * (8 + rnd() * 25), 3, 1.7);
    }
  }

  // Everything that will be needed is made before the door opens, one set at a time.
  ready(id) { return PLACES[id] ? this.make(id) : null; }
}
export { LANE };
