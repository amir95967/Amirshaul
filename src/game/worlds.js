// The five places and the finish: road, buildings, street furniture and what blocks the way.
import * as THREE from 'three';
import { Kit, tree, crown, palm, letters, plane, shade, each } from './kit.js';
import { ground, air, breathe, load } from './mats.js';
import { PLACES, RAIL, SCENES, BARS } from './beyond.js';
import { CHAPTERS, STAGES, stageOf } from './story.js';
import { LANE, HALF, rng } from './track.js';

const PI = Math.PI;
const W = '#f4f2ec';
const RED = '#c5261b';
const styleOf = (ci) => CHAPTERS[ci].id;

// road surface, pavement and how wide it is, kerb paint, what lies beyond
export const PLACE = {
  school: { road: 'asphalt', walk: 'pavers', wide: 4.3, kerb: ['#1d56b8', W], mark: '#e9e6da', ground: 'grass', needs: ['asphalt', 'pavers', 'grass', 'shikun', 'concrete', 'paint', 'metal', 'wood', 'bark', 'leaf'], folk: [6.7, 7.4] },
  army: { road: 'dirt', walk: null, wide: 0, kerb: null, mark: null, ground: 'sand', needs: ['dirt', 'sand', 'canvas', 'concrete', 'paint', 'metal', 'wood', 'bark', 'leaf'] },
  college: { road: 'pavers', walk: 'concrete', wide: 4.6, kerb: ['#b9b4a8', '#b9b4a8'], mark: null, ground: 'grass', needs: ['pavers', 'concrete', 'grass', 'stone', 'paint', 'metal', 'wood', 'bark', 'leaf'], folk: [4.7, 6.4] },
  matrix: { road: 'asphalt', walk: 'concrete', wide: 5, kerb: [W, '#8d9398'], mark: '#f1f0ea', ground: 'concrete', needs: ['asphalt', 'concrete', 'tower', 'paint', 'metal', 'bark', 'leaf'], folk: [5, 7.4] },
  kali: { road: 'tiles', walk: null, wide: 0, kerb: null, mark: null, ground: 'black', needs: ['tiles', 'floor', 'rack', 'paint', 'metal', 'concrete', 'brick'], folk: [4.05, 4.25] },
  next: { road: 'wood', walk: null, wide: 0, kerb: null, mark: null, ground: 'water', needs: ['wood', 'paint', 'metal', 'concrete', 'bark', 'palm'] },
  ...PLACES,
};
export const prepare = (ci) => load(PLACE[styleOf(ci)].needs);


/* ---------------------------------------------------- street furniture -- */
function lamp(k, s, d, x, { h = 6.4, c = '#33373b', warm = '#ffd9a0', on = 0 } = {}) {
  k.cyl('metal', s * x, h / 2, -d, 0.09, h, { c, top: 0.055, n: 10 });
  k.cyl('metal', s * x, 0.25, -d, 0.15, 0.5, { c, n: 10 });
  k.tube('metal', [[s * x, h - 0.1, -d], [s * (x - 0.5), h + 0.28, -d], [s * (x - 1.5), h + 0.36, -d]], 0.045, { c, n: 6, steps: 8 });
  k.box('metal', s * (x - 1.75), h + 0.34, -d, 0.75, 0.09, 0.26, { c });
  k.box('glow', s * (x - 1.75), h + 0.288, -d, 0.6, 0.02, 0.2, { c: warm, glow: on || 0.5, b: 0 });
}

const PAINTS = ['#e9eaec', '#aeb4ba', '#2a2d31', '#7d1518', '#1c3a63', '#c9c3b4', '#4b5a52'];
function car(k, r, x, d, dir, y = 0) {
  const c = PAINTS[Math.floor(r() * PAINTS.length)];
  const z = -d;
  const f = dir;
  k.box('gloss', x, y + 0.56, z, 1.72, 0.5, 4.05, { c, b: 0.19 });
  k.box('gloss', x, y + 0.74, z + f * 1.28, 1.6, 0.26, 1.35, { c, b: 0.13, rx: f * 0.07 });
  k.box('gloss', x, y + 0.36, z, 1.68, 0.3, 3.9, { c: '#1a1b1d', b: 0.1 });
  // Cabin: glass all round, narrower towards the roof
  const g = new THREE.CylinderGeometry(0.62, 0.98, 0.58, 4, 1, true, PI / 4);
  k.shape('glass', g.toNonIndexed(), x, y + 1.06, z - f * 0.22, { s: [1.14, 1, 1.72], c: '#3a4650' });
  k.box('gloss', x, y + 1.36, z - f * 0.24, 1.06, 0.07, 1.62, { c, b: 0.035 });
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      k.cyl('rubber', x + s * 0.76, y + 0.32, z + q * 1.26, 0.32, 0.22, { rz: PI / 2, c: '#141516', n: 18 });
      k.cyl('chrome', x + s * 0.83, y + 0.32, z + q * 1.26, 0.185, 0.09, { rz: PI / 2, c: '#6f757a', n: 10 });
      k.tube('gloss', [[x + s * 0.5, y + 0.8 + (q > 0 ? 0 : 0), z - f * 0.22 + q * 1.22], [x + s * 0.42, y + 1.34, z - f * 0.22 + q * 0.76]], 0.03, { c, n: 5, steps: 2 });
    }
    k.box('glow', x + s * 0.64, y + 0.66, z + f * 2.0, 0.34, 0.13, 0.06, { c: '#fff4dc', glow: 0.9, b: 0.02 });
    k.box('glow', x + s * 0.66, y + 0.7, z - f * 2.01, 0.28, 0.15, 0.05, { c: '#d31a10', glow: 0.7, b: 0.02 });
    k.box('gloss', x + s * 0.98, y + 0.96, z + f * 0.6, 0.2, 0.13, 0.1, { c, b: 0.04 });
  }
  k.box('paint', x, y + 0.44, z - f * 2.03, 0.52, 0.12, 0.02, { c: '#f5c400', b: 0 });
  k.box('paint', x, y + 0.44, z + f * 2.03, 0.52, 0.12, 0.02, { c: '#f5c400', b: 0 });
  shade(k, x, d, 2.9, 5.4, y + 0.02);
}

function bench(k, x, d, ry = 0) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (u, w) => [x + u * c + w * s, -d - u * s + w * c];
  for (const w of [-0.18, 0, 0.18]) { const [a, b] = at(0, w); k.box('wood', a, 0.62, b, 1.7, 0.05, 0.14, { ry, c: '#c99b68' }); }
  for (const h of [0.82, 1.0]) { const [a, b] = at(0, -0.27); k.box('wood', a, h, b, 1.7, 0.13, 0.05, { ry, c: '#c99b68' }); }
  for (const u of [-0.7, 0.7]) { const [a, b] = at(u, 0); k.box('metal', a, 0.36, b, 0.07, 0.5, 0.5, { ry, c: '#2c2f33' }); }
}

/* ------------------------------------------------------------ scenery -- */
const STUCCO = ['#ffffff', '#fbe8c8', '#f3d3ac', '#e9e7e2', '#f6dcc4'];
const SCENE = {
  // Holon: housing blocks on stilts, balconies, solar heaters, ficus trees, cars parked on the kerb
  * school(k, r, s, from, to) {
    const edge = HALF + 5.2;
    for (let d = from; d < to - 4;) {
      yield;
      const w = r() < 0.5 ? 12 : 18;
      const dep = 12;
      const floors = 3 + Math.floor(r() * 3);
      const h = floors * 3;
      const x = s * (edge + dep / 2);
      const z = -(d + w / 2);
      const c = STUCCO[Math.floor(r() * STUCCO.length)];
      k.box('shikun', x, 3 + h / 2, z, dep, h, w, { c, u: 6, b: 0 });
      k.box('concrete', x, 3 + h + 0.35, z, dep + 0.1, 0.7, w + 0.1, { c: '#e8e0d2' });
      k.box('concrete', x + s * 1.5, 1.5, z, dep - 5, 3, w - 2, { c: '#a89c89', b: 0 });
      for (let q = 0; q <= w; q += 6) k.box('concrete', x - s * (dep / 2 - 0.35), 1.5, z - w / 2 + Math.min(w - 0.25, Math.max(0.25, q)), 0.5, 3, 0.5, { c: '#d9d0bf', grime: 0.35 });
      // Balconies with a rail, one column of them per block
      const col = Math.floor(r() * (w / 3));
      for (let f = 0; f < floors; f += 1) {
        const by = 3 + f * 3;
        const bz = z - w / 2 + 1.5 + col * 3;
        const bx = x - s * (dep / 2 + 0.6);
        k.box('concrete', bx, by + 0.1, bz, 1.3, 0.2, 3.1, { c: '#e6ddcc' });
        if (r() < 0.55) k.box('paint', bx - s * 0.6, by + 0.65, bz, 0.08, 0.95, 3.0, { c });
        else { for (let q = -7; q <= 7; q += 1) k.box('metal', bx - s * 0.6, by + 0.65, bz + q * 0.2, 0.025, 0.9, 0.025, { c: '#e8e8e8', b: 0 }); k.box('metal', bx - s * 0.6, by + 1.12, bz, 0.06, 0.05, 3.0, { c: '#e8e8e8' }); }
        for (const q of [-1, 1]) k.box('paint', bx, by + 0.62, bz + q * 1.5, 1.2, 0.9, 0.06, { c });
      }
      for (let q = 0; q < w / 6; q += 1) {
        const hz = z - w / 2 + 3 + q * 6 + r();
        const y = 3 + h + 0.7;
        const hx = x - s * (dep / 2 - 2.2);
        k.cyl('paint', hx, y + 1.35, hz, 0.42, 1.7, { rx: PI / 2, c: '#f3f3f0', n: 16 });
        for (const e of [-0.55, 0.55]) k.box('metal', hx, y + 0.5, hz + e, 0.05, 1.0, 0.05, { c: '#8f959a', b: 0 });
        k.box('glass', hx - s * 0.95, y + 0.6, hz, 1.5, 0.07, 1.7, { rz: s * 0.72, c: '#1a2b4a' });
      }
      if (r() < 0.6) { k.tube('metal', [[x, 3 + h, z], [x, 3 + h + 4, z]], 0.03, { c: '#555', n: 5, steps: 2 }); for (const q of [0.6, 1, 1.4]) k.box('metal', x, 3 + h + 2.4 + q, z, 0.03, 0.03, 1.5 - q * 0.6, { c: '#777', b: 0 }); }
      d += w + 2.6 + r() * 2;
    }
    let n = 0;
    for (let d = from + 2; d < to - 3; d += 6.4 + r() * 1.6, n += 1) {
      yield;
      if (n % 3 === 1) { k.box('concrete', s * (HALF + 2.7), 0.2, -d, 1.3, 0.14, 1.3, { c: '#b7ae9d' }); tree(k, r, s * (HALF + 2.7), 0.15, -d, { h: 2.8 + r() * 0.5, w: 2 + r() * 0.5, tall: 1.6, tint: ['#ffffff', '#dfe8c8', '#c9dcb0'][Math.floor(r() * 3)] }); } else if (r() < 0.78) car(k, r, s * (HALF + 1.42), d, -s, 0.15);
    }
    for (let d = from + 9; d < to; d += 27) lamp(k, s, d, HALF + 0.75, { h: 7 });
    if (s > 0) for (let d = from + 6; d < to - 24; d += 24) {
      yield;
      const px = s * (HALF + 4.7);
      for (const q of [0, 24]) if (q === 0 || d + 48 >= to) { k.cyl('wood', px, 4.4, -(d + q), 0.14, 8.8, { c: '#8a7358', top: 0.1, n: 9 }); k.box('wood', px, 8.2, -(d + q), 1.7, 0.11, 0.11, { c: '#7a6247' }); }
      for (const q of [-0.7, 0, 0.7]) k.tube('rubber', [0, 0.25, 0.5, 0.75, 1].map((t) => [px + q, 8.3 - Math.sin(t * PI) * 0.75, -(d + t * 24)]), 0.016, { c: '#111', n: 4, steps: 10 });
    }
  },

  // A desert base like any other: tents, blast walls, cypresses, a water tower. No real place.
  * army(k, r, s, from, to, deep = false) {
    for (let d = from + 2; d < to - 6; d += 11 + r() * 2) {
      yield;
      const x = s * (HALF + 8.4);
      if (r() < 0.62) {
        const w = 6.2;
        const l = 7.6;
        const g = new THREE.BufferGeometry();
        // Tent cloth: ridge, sagging slopes, short walls
        const rows = [[-w / 2, 0], [-w / 2, 1.5], [-w / 4, 2.35], [0, 3.5], [w / 4, 2.35], [w / 2, 1.5], [w / 2, 0]];
        const p = [];
        const uv = [];
        const N = 7;
        for (let i = 0; i <= N; i += 1) for (const [a, b] of rows) { const t = i / N; const sag = b > 1.6 ? Math.sin(t * PI * 2) ** 2 * 0.13 : 0; p.push(a, b - sag, (t - 0.5) * l); uv.push((a + b) / 2.5, (t * l) / 2.5); }
        const ix = [];
        for (let i = 0; i < N; i += 1) for (let q = 0; q < rows.length - 1; q += 1) { const a = i * rows.length + q; ix.push(a, a + rows.length, a + 1, a + 1, a + rows.length, a + rows.length + 1); }
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
        const c = r() < 0.5 ? '#7d7a4e' : '#94875c';
        k.shape('canvas', g, x, 0, -(d + 4), { ry: PI / 2, c });
        const tri = new THREE.Shape([[-w / 2, 0], [-w / 2, 1.5], [-w / 4, 2.35], [0, 3.5], [w / 4, 2.35], [w / 2, 1.5], [w / 2, 0], [0.8, 0], [0.45, 2.1], [-0.45, 2.1], [-0.8, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
        k.shape('canvas', new THREE.ShapeGeometry(tri), x - s * l * 0.5, 0, -(d + 4), { ry: (-s * PI) / 2, c, uv: [0.4, 0.4] });
        k.quad('paint', x - s * (l * 0.5 - 0.4), 1.05, -(d + 4), 1.7, 2.1, { ry: (-s * PI) / 2, c: '#0c0b08' });
        for (const q of [-1, 1]) for (const e of [-3.4, 0, 3.4]) { k.tube('rubber', [[x + e, 1.5, -(d + 4) + (q * w) / 2], [x + e, 0, -(d + 4) + q * (w / 2 + 1.3)]], 0.014, { c: '#d8cda9', n: 4, steps: 2 }); }
        shade(k, x, d + 4, l + 3, w + 3);
      } else {
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.tube('metal', [[x + a * 1.7, 0, -(d + 4) + b * 1.7], [x + a * 1.2, 7, -(d + 4) + b * 1.2]], 0.1, { c: '#7d7355', n: 8, steps: 2 });
        for (const y of [2.4, 4.8]) for (const q of [-1, 1]) { k.box('metal', x, y, -(d + 4) + q * 1.45, 2.9, 0.1, 0.08, { c: '#7d7355' }); k.box('metal', x + q * 1.45, y, -(d + 4), 0.08, 0.1, 2.9, { c: '#7d7355' }); }
        k.cyl('paint', x, 8.4, -(d + 4), 2, 2.7, { c: '#b9b79c', n: 26 });
        k.cyl('paint', x, 10.1, -(d + 4), 2.12, 0.75, { c: '#9b9a80', n: 26, top: 0.25 });
        shade(k, x, d + 4, 6, 6);
      }
    }
    // Blast walls and sandbags near the road
    for (let d = from + 1; d < to; d += 1.55) {
      yield;
      const part = Math.floor(d / 14) % 3;
      if (part === 0) {
        const x = s * (HALF + 2.1);
        k.box('concrete', x, 1.5, -d, 0.26, 3, 1.5, { c: '#c9c1ae', b: 0.03, u: d * 1.7, grime: 0.2 });
        k.box('concrete', x, 0.25, -d, 1.1, 0.5, 1.5, { c: '#c1b8a3', b: 0.08, grime: 0.25 });
      } else if (part === 1 && Math.floor(d / 1.55) % 2) {
        for (let q = 0; q < 3; q += 1) for (let e = 0; e < 3 - q; e += 1) k.ball('canvas', s * (HALF + 1.5 + (r() - 0.5) * 0.12), 0.17 + q * 0.29, -(d + e * 0.92 + q * 0.46), 0.3, 0.19, 0.5, { c: ['#cdb98d', '#bfa97c', '#d6c49b'][(q + e) % 3], n: 9 });
      }
    }
    for (let d = from; d < to; d += 4.6 + r() * 2.6) {
      yield;
      const x = s * (HALF + 3.5 + r() * 0.5);
      k.tube('bark', [[x, -0.1, -d], [x, 1.4, -d]], 0.12, { c: '#84705a', n: 6, steps: 2 });
      const h = 6 + r() * 2.4;
      for (let q = 0; q < 8; q += 1) { const t = q / 7; crown(k, r, x, 0.8 + t * h * 0.92, -d, 0.2 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8, h / 9, 8, '#ffffff', 1, 0.95); }
      shade(k, x, d, 2.6, 2.6);
    }
    for (let d = from + 16; d < to; d += 40) {
      yield;
      const x = s * (HALF + 15);
      for (const [a, b] of [[-1, -1], [1, -1], [0, 1.2]]) k.tube('metal', [[x + a * 0.9, 0, -d + b * 0.9], [x + a * 0.22, 20, -d + b * 0.22]], 0.07, { c: r() < 0.5 ? '#c43a2c' : '#e8e6e0', n: 6, steps: 2 });
      for (let q = 1; q < 13; q += 1) { const g = 0.92 - q * 0.052; k.box('metal', x, q * 1.5, -d - g * 0.9, g * 1.9, 0.05, 0.05, { c: q % 4 < 2 ? '#c43a2c' : '#e8e6e0', b: 0, rz: q % 2 ? 0.35 : -0.35 }); }
      k.ball('paint', x - s * 0.7, 15, -d + 0.5, 0.35, 1.1, 1.1, { c: '#e6e7e6', n: 16 });
      k.box('glow', x, 20.2, -d, 0.2, 0.25, 0.2, { c: '#ff2010', glow: 6 });
    }
    // Fence line behind, and dunes on the horizon
    for (let d = from; d < to; d += 3) { k.cyl('metal', s * (HALF + 20), 1.5, -d, 0.05, 3, { c: '#8f8d84', n: 6 }); }
    for (const y of [0.6, 1.3, 2, 2.7]) k.box('metal', s * (HALF + 20), y, -(from + to) / 2, 0.02, 0.02, to - from, { c: '#8f8d84', b: 0 });
    if (deep) for (let d = from; d < to - 8; d += 30) k.ball('sand', s * (HALF + 46), -3, -d, 26, 9 + r() * 6, 24, { c: '#f6dfb4', n: 22, rz: s * 0.05 });
  },

  // Campus at dusk: stone halls with the lights on, screens full of code, lamps between the trees
  * college(k, r, s, from, to) {
    for (let d = from; d < to - 4;) {
      yield;
      const w = 18;
      const dep = 12;
      const h = r() < 0.6 ? 9 : 13.5;
      const x = s * (HALF + 7.6 + dep / 2);
      const z = -(d + w / 2);
      k.box('stone', x, 0.6 + h / 2, z, dep, h, w, { u: 9, v: h / 2, b: 0 });
      k.box('concrete', x, 0.3, z, dep + 1.6, 0.6, w + 1, { c: '#a79f8e', grime: 0.3 });
      k.box('concrete', x, 0.6 + h + 0.3, z, dep + 0.9, 0.6, w + 0.9, { c: '#d6cbb5' });
      const ex = x - s * (dep / 2 + 1.1);
      k.box('concrete', ex, 4.5, z, 2.8, 0.35, 5.6, { c: '#cfc5b0' });
      for (const q of [-2.4, 2.4]) k.cyl('concrete', ex - s * 1.05, 2.45, z + q, 0.2, 3.8, { c: '#cfc5b0', n: 14 });
      k.box('glow', ex, 4.29, z, 2.2, 0.03, 4.8, { c: '#ffc98a', glow: 2.6, b: 0 });
      d += w + 4 + r() * 3;
    }
    for (let d = from + 4; d < to - 3; d += 15 + r() * 3) {
      yield;
      // An outdoor screen with code on it
      const w = 4.4;
      const h = 2.7;
      const x = s * (HALF + 3.1);
      const ry = -s * (PI / 2 - 0.62);
      const y = 1.5;
      const at = (u, v, q = 0) => [x + Math.cos(ry) * u + Math.sin(ry) * q, y + v, -d - Math.sin(ry) * u + Math.cos(ry) * q];
      k.box('metal', ...at(0, h / 2), w + 0.2, h + 0.2, 0.16, { ry, c: '#1b1d21' });
      k.box('metal', ...at(0, -0.75), 0.3, 1.5, 0.2, { ry, c: '#1b1d21' });
      k.quad('glow', ...at(0, h / 2, 0.085), w, h, { ry, c: '#0b1a2b', glow: 0.9 });
      const code = ['#ffc21a', '#ff7a45', '#d7e6f5', '#5fd9c0', '#7fb0ff'];
      for (let q = 0; q < 9; q += 1) {
        let u = -w / 2 + 0.25 + [0, 1, 2, 2, 1, 2, 3, 1, 0][q] * 0.26;
        for (let e = 0; e < 4; e += 1) { const len = 0.2 + r() * 0.75; if (u + len > w / 2 - 0.3) break; k.quad('glow', ...at(u + len / 2, h - 0.3 - q * 0.265, 0.092), len, 0.095, { ry, c: code[Math.floor(r() * 5)], glow: 2.6 }); u += len + 0.12; }
      }
      shade(k, x, d, 4, 2.4, 0.17);
      if (d + 6 < to) bench(k, s * (HALF + 2.2), d + 6.5, -s * PI / 2);
    }
    for (let d = from + 1; d < to; d += 8.6 + r() * 2) {
      yield;
      const x = s * (HALF + 5.6);
      tree(k, r, x, 0.1, -d, { h: 3 + r() * 0.6, w: 1.9 + r() * 0.4, tall: 1.6, tint: '#cfe0c0' });
      k.box('glow', x + 0.35, 0.22, -d + 0.4, 0.16, 0.05, 0.16, { c: '#ffc27a', glow: 6 });
    }
    for (let d = from + 5; d < to; d += 12) {
      yield;
      const x = s * (HALF + 0.85);
      k.cyl('metal', x, 1.9, -d, 0.06, 3.8, { c: '#22262b', n: 10 });
      k.cyl('metal', x, 3.98, -d, 0.3, 0.06, { c: '#22262b', n: 18 });
      k.cyl('glow', x, 3.78, -d, 0.15, 0.3, { c: '#ffd9a0', glow: 7, n: 14 });
      k.quad('shade', x, 0.17, -d, 0.01, 0.01, { rx: -PI / 2 });
    }
  },

  // The business park: towers of glass, wide pavements, planters
  * matrix(k, r, s, from, to) {
    for (let d = from; d < to - 5;) {
      yield;
      const w = r() < 0.5 ? 12 : 18;
      const h = 20 + Math.floor(r() * 7) * 4;
      const dep = 12;
      const x = s * (HALF + 7.4 + dep / 2);
      const z = -(d + w / 2);
      const c = ['#ffffff', '#c9dbe6', '#8fb3c9', '#e9dcc6'][Math.floor(r() * 4)];
      k.box('tower', x, 4 + h / 2, z, dep, h, w, { c, u: 6, b: 0 });
      k.box('tower', x + s * 0.8, 2, z, dep - 1.6, 4, w - 1.6, { c: '#dfe9ef', u: 6, v: 6.8, b: 0 });
      k.box('paint', x, 4, z, dep + 0.5, 0.5, w + 0.5, { c: '#f2f3f3' });
      k.box('paint', x, 4 + h + 0.4, z, dep + 0.2, 0.8, w + 0.2, { c: '#e3e6e8' });
      k.box('metal', x, 4 + h + 1.8, z, dep * 0.5, 2, w * 0.45, { c: '#b7bdc2' });
      for (const q of [-1, 1]) k.box('concrete', x - s * (dep / 2 - 0.3), 2, z + q * (w / 2 - 0.5), 0.6, 4, 0.6, { c: '#eceae6' });
      if (r() < 0.55) { k.box('paint', x - s * (dep / 2 + 1.6), 3.5, z, 3.2, 0.16, 5, { c: '#ffffff' }); k.box('glow', x - s * (dep / 2 + 1.6), 3.41, z, 2.8, 0.02, 4.6, { c: '#fff3dd', glow: 1.3, b: 0 }); }
      d += w + 3 + r() * 4;
    }
    for (let d = from + 3; d < to; d += 10.5 + r() * 3) {
      yield;
      const x = s * (HALF + 3.3);
      k.box('concrete', x, 0.5, -d, 1.8, 0.7, 3.4, { c: '#dcdad3', b: 0.05, grime: 0.15 });
      k.box('grass', x, 0.84, -d, 1.5, 0.06, 3.1, { b: 0 });
      tree(k, r, x, 0.8, -d, { h: 2.5 + r() * 0.5, w: 1.7, tall: 1.7, tint: '#e6efce' });
      shade(k, x, d, 3, 4.6, 0.165);
    }
    for (let d = from + 1; d < to; d += 2.6) k.cyl('metal', s * (HALF + 0.75), 0.55, -d, 0.075, 0.9, { c: '#c8ccd0', n: 10 });
    for (let d = from + 8; d < to; d += 22) lamp(k, s, d, HALF + 1.2, { h: 7.5, c: '#c4c9cd' });
  },

  // Inside the server hall: two floors of racks, light lines overhead, trays of yellow cable
  * kali(k, r, s, from, to) {
    const x = HALF + 1.65;
    const mid = -(from + to) / 2;
    const long = to - from;
    for (const [y, u] of [[1.2, 0], [4.35, 3]]) k.box('rack', s * (x + 0.5), y, mid, 1, 2.4, long, { v: 1.2, u, b: 0, c: '#ffffff' });
    k.box('metal', s * (x + 0.3), 2.78, mid, 1.9, 0.74, long, { c: '#2a2f36', b: 0.02 });
    k.box('glow', s * (x - 0.66), 2.5, mid, 0.05, 0.05, long, { c: '#ffb400', glow: 5, b: 0 });
    k.box('metal', s * (x + 0.3), 5.9, mid, 1.9, 0.7, long, { c: '#1c2026', b: 0.02 });
    // Handrail along the upper floor
    for (const y of [3.65, 4.1]) k.box('chrome', s * (x - 0.6), y, mid, 0.035, 0.035, long, { c: '#aab4bd', b: 0 });
    for (let d = from; d < to; d += 2.4) k.box('chrome', s * (x - 0.6), 3.62, -d, 0.04, 0.95, 0.04, { c: '#aab4bd', b: 0 });
    // Cable trays with bundles that run the whole way
    k.box('metal', s * 2.55, 6.35, mid, 1.15, 0.05, long, { c: '#6f7a85', b: 0 });
    for (const q of [-1, 1]) k.box('metal', s * 2.55 + q * 0.57, 6.44, mid, 0.04, 0.22, long, { c: '#6f7a85', b: 0 });
    const n = Math.max(2, Math.round(long / 6));
    for (let q = 0; q < 5; q += 1) k.tube('rubber', Array.from({ length: n + 1 }, (_, i) => [s * 2.55 - 0.4 + q * 0.2 + Math.sin(i * 1.7 + q) * 0.04, 6.45 + (q % 2) * 0.07, -(from + (long * i) / n)]), 0.075, { c: q === 3 ? '#2b62b8' : q === 1 ? '#d9dcdf' : '#f0b000', n: 6, steps: n * 2 });
    for (let d = from + 3; d < to; d += 7.2) {
      yield;
      // A loop of cable dropping from the tray to a rack
      k.tube('rubber', [[s * 2.9, 6.5, -d], [s * 3.5, 6.1, -d - 0.1], [s * (x - 0.35), 5.4, -d], [s * (x - 0.2), 5.0, -d]], 0.055, { c: r() < 0.7 ? '#f0b000' : '#d9dcdf', n: 6, steps: 12 });
    }
    k.box('metal', s * (x + 2.2), 3.2, mid, 0.3, 8.6, long, { c: '#14171b', b: 0 });
  },

  * next(k, r, s, from, to) {
    for (let d = from; d < to; d += 3) {
      yield;
      const x = s * (HALF + 0.25);
      k.cyl('wood', x, 0.3, -d, 0.13, 1.7, { c: '#b99a74', n: 10 });
      k.cyl('wood', x, -2, -d, 0.2, 4, { c: '#6b5a48', n: 9 });
      if (d + 3 < to) for (const y of [0.55, 0.95]) k.tube('canvas', [[x, y, -d], [x, y - 0.13, -d - 1.5], [x, y, -d - 3]], 0.03, { c: '#d9c7a1', n: 5, steps: 6 });
    }
    for (let d = from + 5; d < to; d += 13) {
      yield;
      lamp(k, s, d, HALF + 0.3, { h: 4.6, c: '#ece7dc', on: 3 });
      if (d + 7 < to) { k.box('concrete', s * (HALF + 1.3), 0.35, -(d + 6.5), 1.7, 0.8, 1.7, { c: '#efe8da', b: 0.06 }); k.cyl('wood', s * (HALF + 1.3), -2, -(d + 6.5), 0.5, 4, { c: '#6b5a48', n: 10 }); palm(k, r, s * (HALF + 1.3), 0.6, -(d + 6.5), 6 + r() * 1.6); }
    }
    for (let d = from + 14; d < to; d += 34) {
      yield;
      // Sails far out
      const x = s * (34 + r() * 26);
      k.ball('gloss', x, -1.1, -d, 1.1, 0.6, 3.4, { c: '#f5f3ee', n: 14 });
      const t = new THREE.BufferGeometry();
      t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 8, 0.2, 0, 0.3, -3.2, 0, 0.4, 0.4, 0, 7, 0.4, 0, 0.4, 3], 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 3, 1, 0, 0, 0, 0, 3, 1, 0], 2)); t.computeVertexNormals();
      k.shape('canvas', t, x, -0.6, -d, { c: '#fffaf0' });
    }
  },
  ...SCENES,
};

/* --------------------------------------------------------------- road -- */
function deck(k, id, seg, from, to) {
  const p = PLACE[id];
  const cuts = [...seg.gaps].sort((a, b) => a.d0 - b.d0);
  const wide = id === 'kali' ? HALF + 1.7 : HALF;
  let a = from;
  const slab = (lo, hi) => {
    if (hi - lo < 0.05) return;
    const mid = -(lo + hi) / 2;
    if (id === 'next') k.box('wood', 0, -0.16, mid, HALF * 2 + 0.7, 0.32, hi - lo, { c: '#d8b48a', b: 0.02 });
    else if (id === 'kali') k.box('floor', 0, -0.03, mid, wide * 2, 0.06, hi - lo, { b: 0, m: 2.4 });
    else if (id === 'space') { k.box('hull', 0, -0.2, mid, HALF * 2, 0.4, hi - lo, { c: '#59616b', b: 0.03, v: -mid }); for (let d = Math.ceil(lo / 4.2) * 4.2; d < hi - 1.8; d += 4.2) for (const l of [-0.5, 0.5]) k.box('glow', l * LANE, 0.004, -(d + 0.9), 0.09, 0.012, 1.5, { c: '#8fdcff', glow: 2.6, b: 0 }); }
    else if (id === 'future') { k.box('wet', 0, -0.03, mid, HALF * 2, 0.06, hi - lo, { b: 0, c: '#8f97a3', v: -mid }); for (let d = Math.ceil(lo / 4.2) * 4.2; d < hi - 2; d += 4.2) for (const l of [-0.5, 0.5]) k.box('glow', l * LANE, 0.006, -(d + 1), 0.1, 0.01, 1.9, { c: '#e6f6ff', glow: 1.7, b: 0 }); }
    else k.box(p.road, 0, -0.3, mid, HALF * 2, 0.6, hi - lo, { b: 0.02, c: id === 'college' ? '#cfc8bb' : id === 'sea' ? '#9fc2b4' : '#ffffff', v: -mid, u: id === 'army' ? 3.6 : 0 });
  };
  for (const g of cuts) { slab(a, g.d0); a = g.d1; pit(k, id, g); }
  slab(a, to);

  if (p.mark) {
    for (let d = Math.max(from, 1); d < to - HALF * 2; d += 4.2) {
      if (cuts.some((g) => d + 2 > g.d0 - 0.4 && d < g.d1 + 0.4)) continue;
      for (const l of [-0.5, 0.5]) k.quad('mark', l * LANE, 0.004, -(d + 1), 0.12, 2, { rx: -PI / 2, c: p.mark, uv: [0.12, 1.4] });
    }
    for (const s of [-1, 1]) { let b = from; for (const g of [...cuts, { d0: seg.turn ? seg.len - HALF : to }]) { if (g.d0 - b > 0.5) k.quad('mark', s * (HALF - 0.22), 0.004, -(b + g.d0) / 2, 0.1, g.d0 - b, { rx: -PI / 2, c: p.mark, uv: [0.1, (g.d0 - b) * 0.7] }); b = g.d1; } }
  }
  if (id === 'college') for (const s of [-1, 1]) k.box('concrete', s * (HALF - 0.1), 0.004, -(from + to) / 2, 0.24, 0.02, to - from, { c: '#e5ddcd', b: 0 });
}

function pit(k, id, g) {
  const mid = -(g.d0 + g.d1) / 2;
  const l = g.d1 - g.d0;
  const wide = id === 'kali' ? HALF + 1.7 : HALF;
  const c = { army: '#8d7147', kali: '#3a4048', next: '#24474f' }[id] || '#8b8378';
  const t = id === 'army' ? 'sand' : 'concrete';
  if (id === 'space' || id === 'future') {
    // Torn open: lit edges and bare beams
    const w2 = id === 'space' ? HALF : HALF + 0.2;
    for (const [d, e] of [[g.d0, 1], [g.d1, -1]]) { k.box('hull', 0, -0.5, -d + e * 0.12, w2 * 2, 0.95, 0.24, { c: '#4c545b', b: 0.02 }); k.box('glow', 0, 0.02, -d + e * 0.05, w2 * 2, 0.05, 0.08, { c: '#ffb400', glow: 7, b: 0 }); k.box('glow', 0, -0.75, -d - e * 0.01, w2 * 2, 0.05, 0.03, { c: '#ff2436', glow: 6, b: 0 }); }
    for (const q of [-2.4, -0.8, 0.9, 2.5]) k.tube('metal', [[q, -0.7, -g.d0], [q + 0.2, -1.1, mid], [q, -0.7, -g.d1]], 0.07, { c: '#6d757d', n: 6, steps: 8 });
    if (id === 'future') { for (const s of [-1, 1]) k.box('concrete', s * (HALF + 0.15), -5, mid, 0.3, 9.9, l, { c: '#1b1e24', b: 0 }); for (const [d, e] of [[g.d0, 1], [g.d1, -1]]) k.box('concrete', 0, -5.4, -d + e * 0.15, HALF * 2, 9, 0.3, { c: '#1b1e24', b: 0 }); k.box('glow', 0, -9, mid, HALF * 2, 0.1, l, { c: '#ff3fb4', glow: 0.5, b: 0 }); }
    return;
  }
  if (id !== 'next') {
    for (const [d, w] of [[g.d0 - 0.15, 1], [g.d1 + 0.15, 1]]) k.box(t, 0, -3.1 * w, -d, wide * 2, 5.4, 0.3, { c, b: 0 });
    for (const s of [-1, 1]) k.box(t, s * (wide + 0.15), -2.8, mid, 0.3, 5.5, l, { c, b: 0 });
    k.box(t, 0, -5.6, mid, wide * 2, 0.2, l, { c: '#1c1a17', b: 0 });
    // Pipes and cables laid bare at the bottom of the trench
    k.cyl('metal', 0, -1.5, mid - 0.7, 0.22, wide * 2, { rz: PI / 2, c: '#3f6c9b', n: 14 });
    k.cyl('metal', 0, -2.1, mid + 0.5, 0.3, wide * 2, { rz: PI / 2, c: '#77706a', n: 14 });
    for (const q of [0, 0.16, 0.32]) k.tube('rubber', [[-wide, -1.1, mid + 0.6 + q], [0, -1.35, mid + 0.6 + q], [wide, -1.1, mid + 0.6 + q]], 0.05, { c: q ? '#e8a800' : '#c5261b', n: 6, steps: 10 });
  }
  // Warning strip at both lips
  for (const d of [g.d0 - 0.28, g.d1 + 0.28]) for (let q = 0; q < 14; q += 1) k.quad(id === 'next' ? 'paint' : 'mark', -HALF + (q + 0.5) * (HALF / 7), id === 'next' ? 0.012 : 0.007, -d, HALF / 7, 0.42, { rx: -PI / 2, c: q % 2 ? '#1a1a1a' : '#f2b600', uv: [0.4, 0.4] });
  for (const s of [-1, 1]) for (const d of [g.d0 - 0.3, g.d1 + 0.3]) {
    const x = s * (HALF + 0.1);
    k.cyl('paint', x, 0.4, -d, 0.2, 0.75, { c: '#e2571c', top: 0.045, n: 14 });
    k.cyl('paint', x, 0.45, -d, 0.142, 0.17, { c: '#f3f1ea', top: 0.105, n: 14 });
    k.box('glow', x, 0.84, -d, 0.12, 0.14, 0.06, { c: '#ff8a00', glow: 5 });
  }
}

function pavement(k, id, s, from, to, seg) {
  const p = PLACE[id];
  const mid = -(from + to) / 2;
  if (RAIL[id]) { if (to - from > 1) RAIL[id](k, s, from, to, seg); return; }
  if (!p.walk || to - from < 0.5) return;
  k.box(p.walk, s * (HALF + 0.3 + p.wide / 2), 0, mid, p.wide, 0.3, to - from, { b: 0.01, c: id === 'matrix' ? '#e6e5e1' : id === 'college' ? '#cfc6b5' : '#ffffff', v: 0 });
  // Kerb stones, a metre and a half each
  let n = 0;
  for (let d = from; d < to - 0.1; d += 1.5, n += 1) { const l = Math.min(1.5, to - d); k.box('concrete', s * (HALF + 0.15), 0.02, -(d + l / 2), 0.3, 0.32, l - 0.015, { c: p.kerb[Math.floor(n / 1) % 2], b: 0.035, grime: 0.2 }); }
}

// The board at a corner: chevrons, so there is never a doubt which way to swipe.
function corner(k, id, len, dir) {
  const z = -(len + HALF + 0.55);
  for (const x of [-3, 0, 3]) k.cyl('metal', x, 1.1, z - 0.12, 0.07, 2.4, { c: '#7f868c', n: 10 });
  k.box('paint', 0, 1.55, z, HALF * 2 + 0.2, 1.7, 0.09, { c: '#111214', b: 0.02 });
  for (let q = -2; q <= 2; q += 1) for (const v of [-1, 1]) k.box(BARS[id] ? 'glow' : 'sign', q * 1.42 + dir * 0.0, 1.55 + v * 0.38, z + 0.055, 1.02, 0.4, 0.03, { rz: -dir * v * 0.82, c: '#ffbe0a', b: 0, glow: BARS[id] ? 1.5 : 1 });
  for (const x of [-HALF, HALF]) k.box('glow', x, 2.52, z, 0.2, 0.2, 0.1, { c: '#ff8a00', glow: 6 });
  // Steel rail on the outside of the bend
  const x = -dir * (HALF + 0.3);
  if (id !== 'kali') { for (const e of [-1, 0, 1]) k.box('metal', x, 0.4, -len - e * HALF * 0.85, 0.1, 0.9, 0.12, { c: '#8d9398' }); for (const y of [0.52, 0.72]) k.box('metal', x + dir * 0.07, y, -len, 0.06, 0.15, HALF * 2 + 0.6, { c: '#b9bfc4', b: 0.03 }); }
}

/* ---------------------------------------------------------- obstacles -- */
// L jump over (under 1 m), H slide under (opening of 1.15 m), B go around
const stripes = (k, y, h, w, z = 0) => {
  const n = Math.max(3, Math.round(w / 0.55));
  for (let q = 0; q < n; q += 1) k.box('paint', -w / 2 + (q + 0.5) * (w / n), y, z, w / n - 0.001, h, 0.12, { c: q % 2 ? '#f4f2ec' : RED, b: 0.004 });
};
const posts = (k, w, h, c) => { for (const s of [-1, 1]) { k.box('metal', (s * w) / 2, h / 2, 0, 0.14, h, 0.14, { c, b: 0.02 }); k.box('metal', (s * w) / 2, 0.03, 0, 0.4, 0.06, 0.4, { c }); } };

const BLOCKS = {
  school: {
    text: ['H', 'גובה מוגבל', 2.14, 0.05, 5, 0.56, 0.6],
    L(k, w) { each(w, 2.1, (x, l) => { k.box('concrete', x, 0.36, 0, l - 0.12, 0.72, 0.85, { c: '#cfc8ba', b: 0.05, grime: 0.25 }); k.box('grass', x, 0.73, 0, l - 0.34, 0.04, 0.62, { b: 0 }); for (let q = 0; q < 5; q += 1) k.ball('grass', x - l / 2 + 0.35 + q * ((l - 0.7) / 4), 0.76, (q % 2) * 0.16 - 0.08, 0.24, 0.15, 0.22, { c: '#e9f3c4', n: 9 }); }); },
    H(k, w) { posts(k, w, 2.75, '#d9dcdf'); stripes(k, 1.44, 0.28, w); k.box('metal', 0, 2.7, 0, w + 0.2, 0.12, 0.12, { c: '#d9dcdf' }); k.box('sign', 0, 2.14, 0, w - 0.3, 0.86, 0.06, { c: '#1553ad', b: 0.02 }); k.box('sign', 0, 2.14, 0.035, w - 0.5, 0.68, 0.01, { c: '#f4f2ec', b: 0 }); k.box('sign', 0, 2.14, 0.042, w - 0.6, 0.6, 0.01, { c: '#1553ad', b: 0 }); },
    B(k) {
      k.box('paint', 0, 0.86, 0, 1.95, 1.25, 1.35, { c: '#2f7a48', b: 0.1, grime: 0.3 });
      k.box('paint', 0, 1.56, 0, 2.05, 0.16, 1.45, { c: '#276a3d', b: 0.06 });
      k.box('paint', 0, 1.72, -0.1, 1.85, 0.22, 1.1, { c: '#276a3d', b: 0.1 });
      for (const s of [-1, 1]) { k.box('metal', s * 1.02, 1.2, 0, 0.1, 0.12, 0.7, { c: '#555b60' }); for (const z of [-0.5, 0.5]) k.cyl('rubber', s * 0.78, 0.14, z, 0.14, 0.1, { rz: PI / 2, c: '#1a1a1a', n: 12 }); }
      for (let q = -3; q <= 3; q += 1) k.box('paint', q * 0.26, 0.86, 0.69, 0.07, 1.05, 0.03, { c: '#276a3d' });
      k.ball('rubber', 0.55, 1.88, 0.1, 0.42, 0.26, 0.36, { c: '#16181a', n: 12 }); k.ball('rubber', -0.3, 1.88, 0, 0.36, 0.24, 0.36, { c: '#e6e4de', n: 12 });
    },
  },
  army: {
    L(k, w) { each(w, 2.2, (x, l) => { k.box('concrete', x, 0.12, 0, l - 0.06, 0.24, 0.72, { c: '#cbc2ae', b: 0.03, grime: 0.3 }); k.box('concrete', x, 0.36, 0, l - 0.06, 0.34, 0.44, { c: '#cbc2ae', b: 0.1 }); k.box('concrete', x, 0.62, 0, l - 0.06, 0.4, 0.22, { c: '#cbc2ae', b: 0.04 }); for (const s of [-0.28, 0.28]) k.box('paint', x + s * l, 0.6, 0.115, 0.34, 0.12, 0.01, { c: '#d9a400', b: 0 }); }); },
    H(k, w) {
      posts(k, w, 2.9, '#6d6a4a');
      stripes(k, 1.36, 0.16, w);
      // Shade net, hung in folds
      const n = Math.round(w * 5);
      for (let q = 0; q < n; q += 1) { const t = q / (n - 1); k.box('canvas', -w / 2 + t * w, 2.12, Math.sin(t * w * 5) * 0.07, w / n + 0.05, 1.32 - Math.abs(Math.sin(t * w * 2.4)) * 0.1, 0.05, { c: ['#6b6b3f', '#7f7a4a', '#59603a', '#8a8052'][q % 4], b: 0, ry: Math.cos(t * w * 5) * 0.4 }); }
      k.cyl('metal', 0, 2.8, 0, 0.05, w, { rz: PI / 2, c: '#6d6a4a', n: 8 });
    },
    B(k) {
      const crate = (x, y, z, w, h, d, ry) => { k.box('wood', x, y + h / 2, z, w, h, d, { c: '#8b8a5e', b: 0.015, ry }); for (const s of [-1, 1]) k.box('wood', x, y + h / 2 + s * (h / 2 - 0.09), z, w + 0.05, 0.14, d + 0.05, { c: '#75744c', b: 0.01, ry }); };
      crate(0, 0.08, 0, 2, 0.95, 1.2, 0); crate(-0.1, 1.05, 0, 1.55, 0.8, 1.05, 0.09); crate(0.25, 1.87, -0.05, 0.95, 0.55, 0.8, -0.16);
      for (const s of [-1, 0, 1]) k.box('wood', s * 0.8, 0.04, 0, 0.16, 0.09, 1.25, { c: '#a08a66' });
      k.box('paint', 0, 0.55, 0.62, 0.9, 0.2, 0.01, { c: '#e8dfb8', b: 0 });
    },
  },
  college: {
    // Bugs: lacquered beetles with their lights on
    L(k, w) {
      each(w, 2.2, (x) => {
        k.ball('gloss', x, 0.4, -0.05, 0.8, 0.46, 0.62, { c: '#a8140c', n: 22 });
        k.box('gloss', x, 0.62, -0.05, 0.03, 0.5, 1.1, { c: '#1a0503', b: 0 });
        k.ball('gloss', x, 0.38, 0.52, 0.4, 0.3, 0.28, { c: '#0d0d0f', n: 16 });
        for (const s of [-1, 1]) {
          k.ball('glow', x + s * 0.18, 0.44, 0.74, 0.075, 0.06, 0.04, { c: '#ffb300', glow: 7, n: 8 });
          for (const [a, b] of [[-0.15, 0.62], [0.28, 0.42]]) k.ball('gloss', x + s * 0.4, b, a, 0.15, 0.1, 0.13, { c: '#0d0d0f', n: 10 });
          for (const z of [-0.35, 0, 0.32]) k.tube('gloss', [[x + s * 0.6, 0.3, z], [x + s * 0.92, 0.36, z * 1.2], [x + s * 1.02, 0.02, z * 1.4]], 0.035, { c: '#0d0d0f', n: 6, steps: 6 });
          k.tube('gloss', [[x + s * 0.12, 0.55, 0.7], [x + s * 0.26, 0.8, 0.86], [x + s * 0.42, 0.84, 1]], 0.016, { c: '#0d0d0f', n: 5, steps: 6 });
        }
      });
    },
    H(k, w) {
      posts(k, w, 2.95, '#23262b');
      k.box('metal', 0, 2.1, 0, w, 1.5, 0.18, { c: '#17191d', b: 0.03 });
      k.quad('glow', 0, 2.12, 0.095, w - 0.2, 1.3, { c: '#07131f', glow: 1 });
      ['#ffc21a', '#e6eef7', '#5fd9c0', '#ff7a45'].forEach((c, q) => k.quad('glow', (q % 2 ? -0.06 : 0.08) * w, 2.55 - q * 0.27, 0.1, w * (0.68 - q * 0.1), 0.11, { c, glow: 3.4 }));
      k.box('glow', 0, 1.33, 0.02, w, 0.05, 0.14, { c: '#ff3a1c', glow: 7, b: 0 });
    },
    B(k) {
      k.box('metal', 0, 0.06, 0, 1.3, 0.12, 0.9, { c: '#1d2024' });
      k.box('metal', 0, 0.45, 0, 0.3, 0.7, 0.2, { c: '#1d2024' });
      k.box('gloss', 0, 1.6, 0, 2, 1.75, 0.2, { c: '#0c0d10', b: 0.05 });
      k.quad('glow', 0, 1.62, 0.105, 1.84, 1.55, { c: '#c1140a', glow: 0.9 });
    },
    text: ['B', '404', 1.62, 0.115, 1.7, 1.06, 3],
  },
  matrix: {
    text: ['H', 'כניסה למורשים בלבד', 2.2, 0.07, 5.8, 0.74, 0.6],
    // Printers left in the way
    L(k, w) {
      each(w, 1.9, (x) => {
        k.box('paint', x, 0.34, 0, 1.25, 0.6, 0.86, { c: '#e3e4e4', b: 0.05, grime: 0.12 });
        k.box('gloss', x, 0.7, -0.05, 1.27, 0.14, 0.8, { c: '#24272b', b: 0.04 });
        k.box('gloss', x, 0.36, 0.43, 1, 0.13, 0.04, { c: '#111214', b: 0.01 });
        k.box('paint', x, 0.33, 0.62, 0.82, 0.015, 0.45, { rx: 0.18, c: '#ffffff', b: 0 });
        k.box('glow', x + 0.44, 0.785, 0.24, 0.2, 0.01, 0.12, { c: '#3f8cff', glow: 2, b: 0 });
        k.box('glow', x + 0.44, 0.62, 0.435, 0.06, 0.03, 0.02, { c: '#ff2a12', glow: 7, b: 0 });
      });
    },
    H(k, w) { posts(k, w, 2.95, '#c9ced2'); k.box('sign', 0, 2.2, 0, w, 1.25, 0.1, { c: '#1b5fa8', b: 0.02 }); k.box('sign', 0, 2.2, 0.055, w - 0.24, 1.02, 0.01, { c: '#f5f6f6', b: 0 }); k.box('sign', 0, 2.2, 0.062, w - 0.34, 0.92, 0.01, { c: '#1b5fa8', b: 0 }); stripes(k, 1.42, 0.22, w); },
    B(k) {
      k.box('metal', 0, 1.35, 0, 1.9, 2.7, 1.15, { c: '#1b1e22', b: 0.04 });
      k.box('rack', 0, 1.35, 0.55, 1.72, 2.4, 0.08, { fit: [0.72, 1], b: 0 });
      for (const s of [-1, 1]) for (const z of [-0.4, 0.4]) k.cyl('rubber', s * 0.75, 0.05, z, 0.07, 0.06, { rz: PI / 2, c: '#111', n: 10 });
      k.box('chrome', 0.82, 1.35, 0.62, 0.04, 0.9, 0.04, { c: '#c9ced2' });
    },
  },
  kali: {
    // Loose cables, phishing hooks, firewalls
    L(k, w) {
      each(w, 0.62, (x, l, q) => {
        const c = ['#f0b000', '#d9dcdf', '#1a1c1f', '#c5261b', '#f0b000'][q % 5];
        const o = (q % 2) * 0.34 - 0.17;
        const h = 0.62 + ((q * 7) % 5) * 0.06;
        k.tube('rubber', [[x - 0.7, 0.05, o - 0.4], [x - 0.6, h * 0.7, o - 0.15], [x, h, o], [x + 0.6, h * 0.66, o + 0.2], [x + 0.75, 0.05, o + 0.45]], 0.062, { c, n: 8, steps: 20 });
      });
      k.tube('rubber', Array.from({ length: 13 }, (_, i) => [-w / 2 + (i / 12) * w, 0.08 + (i % 2) * 0.05, Math.sin(i * 2.1) * 0.35]), 0.07, { c: '#f0b000', n: 8, steps: 40 });
    },
    H(k, w) {
      posts(k, w, 3, '#59636d');
      k.box('metal', 0, 2.95, 0, w + 0.2, 0.18, 0.22, { c: '#59636d' });
      each(w, 2.3, (x, l) => {
        const b = Math.min(l - 0.3, 1.9);
        k.box('paint', x, 1.72, 0, b, 1.04, 0.07, { c: '#f7f5ee', b: 0.02 });
        for (const s of [-1, 1]) k.box('paint', x + s * b * 0.24, 1.96, 0.045, b * 0.56, 0.03, 0.015, { rz: s * 0.44, c: '#b9b2a2', b: 0 });
        k.cyl('gloss', x, 1.64, 0.05, 0.17, 0.05, { rx: PI / 2, c: '#b01c12', n: 20 });
        k.tube('chrome', [[x, 2.9, 0], [x, 2.55, 0], [x, 2.2, 0.02], [x + 0.05, 2.02, 0.14], [x + 0.2, 2.03, 0.18], [x + 0.24, 2.2, 0.14]], 0.03, { c: '#d9dee2', n: 8, steps: 20 });
        k.box('glow', x, 1.18, 0, b, 0.03, 0.08, { c: '#ff2a12', glow: 6, b: 0 });
      });
    },
    B(k) {
      k.box('brick', 0, 1.35, 0, 2, 2.7, 0.62, { b: 0.02, grime: 0.3 });
      k.box('concrete', 0, 2.75, 0, 2.12, 0.14, 0.74, { c: '#8f8d88' });
      // Heat showing through the joints
      for (const [x, y, l, a] of [[-0.5, 0.5, 0.9, 0.5], [0.1, 0.9, 0.8, -0.7], [0.45, 1.5, 0.9, 0.9], [-0.3, 1.8, 0.8, -0.4], [0.2, 2.2, 0.6, 0.6]]) k.box('glow', x, y, 0.315, l, 0.035, 0.01, { rz: a, c: '#ff5a10', glow: 8, b: 0 });
      k.box('metal', 0, 0.06, 0, 2.2, 0.12, 0.9, { c: '#3b4148' });
    },
  },
  ...BARS,
};

/* --------------------------------------------------------- the world -- */
// What lies on the road to help: colour and the word on it.
export const HELPS = { shield: ['#4fc3ff', 'מגן'], magnet: ['#ff5a4a', 'מגנט'], double: ['#5be08c', 'x2'] };
const signs = new Map();
function board(key, lines, o, { lit = 0.35, clear = false } = {}) {
  if (!signs.has(key)) {
    const t = letters(lines, o);
    const m = lit > 1 ? new THREE.MeshBasicMaterial({ map: t, transparent: clear }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: lit, transparent: clear });
    if (lit > 1) m.color.setScalar(lit);
    signs.set(key, breathe(m));
  }
  return signs.get(key);
}

// Words that hang in the air, lit from within.
function sign(w) {
  const h = 160;
  const t = new THREE.Mesh(plane, board(`w${w.text.join()}${w.fg}`, w.text, { w: Math.round((h * w.w) / w.h), h, bg: '#0b0c12', fg: w.fg, sizes: w.text.map(() => 112 / w.text.length), radius: 26, border: 8, edge: w.edge }, { lit: 2.1, clear: true }));
  // The same words on the back, so that they read right from there as well.
  const g = new THREE.Group();
  const b = new THREE.Mesh(plane, t.material);
  b.rotation.y = PI;
  b.position.z = -0.02;
  t.scale.set(w.w, w.h, 1);
  b.scale.set(w.w, w.h, 1);
  g.add(t, b);
  g.position.set(w.x, w.y, w.z);
  g.rotation.y = w.ry;
  return g;
}

export class World {
  constructor(scene, { mirror = true } = {}) {
    this.scene = scene;
    this.mirror = mirror;
    this.groups = new Map();
    this.cache = new Map();
    this.earth = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), ground('grass'));
    this.earth.rotation.x = -PI / 2;
    this.earth.receiveShadow = true;
    // The picture on the ground is tied to the world, not to the plane that follows the runner.
    this.earth.geometry.attributes.uv.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.earth);
    this.pits = [];
    this.todo = [];
  }

  // Changes the ground when the road enters another chapter.
  enter(ci) {
    const p = PLACE[styleOf(ci)];
    this.earth.visible = !!p.ground;
    this.water = p.ground === 'water';
    if (p.ground) { this.earth.material = ground(p.ground); this.scaleOf = { grass: 3.5, sand: 7, concrete: 4, water: 9, black: 5 }[p.ground]; }
    this.earth.position.y = p.depth ?? (this.water ? -1.7 : p.ground === 'black' ? -8.4 : -0.05);
  }

  follow(x, z, t) {
    const { earth } = this;
    if (!earth.visible) return;
    earth.position.x = x;
    earth.position.z = z;
    const m = this.scaleOf;
    const uv = earth.geometry.attributes.uv;
    const o = this.water ? t * 0.35 : 0;
    const h = 210;
    [[-h, -h], [h, -h], [-h, h], [h, h]].forEach(([a, b], i) => uv.setXY(i, ((x + a) / m + o * 0.3) % 1000, (-(z + b) / m + o * 0.12) % 1000));
    uv.needsUpdate = true;
  }

  // Obstacle shapes are made once per chapter and reused.
  block(id, type, wide) {
    const key = id + type + wide;
    if (!this.cache.has(key)) {
      const k = new Kit();
      const w = wide ? HALF * 2 - 0.2 : LANE - 0.12;
      BLOCKS[id][type](k, w);
      if (type !== 'H') shade(k, 0, 0, w + 0.9, type === 'B' ? 2.6 : 2);
      this.cache.set(key, k.meshes());
    }
    return this.cache.get(key);
  }

  // Only the frame of a piece is made at once. The rest is built by `work`, a little in every picture.
  add(seg) {
    const g = new THREE.Group();
    g.position.set(seg.ox, 0, seg.oz);
    g.rotation.y = (seg.heading * PI) / 2;
    g.updateMatrixWorld(true);
    g.matrixAutoUpdate = false;
    this.groups.set(seg.id, g);
    this.scene.add(g);
    // Pits cut the ground open, in world measures.
    for (const c of seg.gaps) {
      const a = new THREE.Vector3(-HALF, 0, -c.d0).applyMatrix4(g.matrixWorld);
      const b = new THREE.Vector3(HALF, 0, -c.d1).applyMatrix4(g.matrixWorld);
      this.pits.push({ id: seg.id, v: [Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)] });
    }
    this.holes();
    this.todo.push({ id: seg.id, it: this.build(seg, g) });
    return g;
  }

  // `ms` is how long it may take now; `upTo` insists that this piece is finished whatever it costs.
  work(ms = 3, upTo = -1) {
    const t = performance.now();
    while (this.todo.length && (this.todo[0].id <= upTo || performance.now() - t < ms)) if (this.todo[0].it.next().done) this.todo.shift();
    return this.todo.length > 0;
  }

  * build(seg, g) {
    const put = (m) => { m.updateMatrixWorld(true); m.traverse((o) => { o.matrixAutoUpdate = false; if (o.isMesh) o.frustumCulled = false; }); g.add(m); m.updateMatrixWorld(true); fresh.push(m); };
    const fresh = [];
    const id = styleOf(seg.ci);
    const place = PLACE[id];
    prepare(seg.ci);
    if (seg.piece >= 1 || seg.portal) prepare((seg.ci + 1) % CHAPTERS.length);
    const r = rng(seg.id * 977 + 13);
    const first = seg.id === 0;
    const from = first ? -46 : HALF;
    const to = seg.turn ? seg.len + HALF : seg.len + 10;
    const k = new Kit();
    deck(k, id, seg, from, to);
    yield;
    const hall = id === 'kali';
    const start = first ? -44 : hall ? (seg.gate ? 15 : 0) : 9;
    const scenery = hall || place.mirror ? new Kit() : k;

    for (const s of [-1, 1]) {
      const end = s === seg.turn ? (hall ? seg.len - HALF - 2.7 : seg.len - 30) : seg.portal ? seg.len - 12 : hall ? seg.len + HALF + (seg.turn ? 2.7 : 0) : seg.len + 22;
      // The side that looks back at the road we came from stays free of anything deep.
      const lo = hall && !seg.gate && !first && s !== -Math.sign(seg.heading || 0) ? HALF + 2.7 : start;
      yield* SCENE[id](scenery, r, s, hall ? Math.max(lo, first ? -44 : HALF) : lo, end, s !== -seg.heading, seg);
      pavement(k, id, s, first ? -46 : HALF, s === seg.turn ? seg.len - HALF - (place.wide + 0.4) : seg.turn ? seg.len + HALF + place.wide + 0.3 : seg.len + 10, seg);
    }
    if (hall) this.hall(scenery, seg, first ? -46 : seg.gate ? 14 : -HALF - 2.6, seg.turn ? seg.len + HALF + 2.6 : seg.len);
    if (seg.turn) {
      corner(k, id, seg.len, seg.turn);
      if (place.walk) k.box(place.walk, 0, 0, -(seg.len + HALF + 0.3 + place.wide / 2), HALF * 2, 0.3, place.wide, { b: 0.01 });
      if (hall) {
        // The wall we run towards
        const w = new Kit();
        const zz = -(seg.len + HALF + 2.2);
        for (const [y, u] of [[1.2, 0], [4.35, 3]]) w.box('rack', 0, y, zz, HALF * 2 + 5, 2.4, 1, { v: 1.2, u, b: 0 });
        w.box('metal', 0, 2.78, zz + 0.1, HALF * 2 + 5, 0.74, 1.4, { c: '#2a2f36' });
        w.box('metal', 0, 6.2, zz, HALF * 2 + 6, 2.6, 1.2, { c: '#1c2026' });
        w.box('glow', 0, 2.5, zz + 0.82, HALF * 2 + 5, 0.05, 0.05, { c: '#ffb400', glow: 5, b: 0 });
        for (const name of w.parts.keys()) { const a = w.parts.get(name); const b = scenery.part(name); const base = b.p.length / 3; for (const q of ['p', 'n', 't', 'c']) for (const v of a[q]) b[q].push(v); for (const v of a.i) b.i.push(v + base); }
      } else {
        // Something to run towards: one more stretch of scenery behind the board.
        const m = new Kit();
        if (id !== 'next') yield* SCENE[id](m, r, 1, 0, id === 'college' || id === 'matrix' ? 24 : 21, false, { len: 0 });
        const words = m.words;
        const back = new THREE.Group();
        for (const x of m.pieces()) { back.add(x); yield; }
        for (const w of words || []) back.add(sign(w));
        back.position.set(-seg.turn * 11, 0, -(seg.len + HALF + 5.4 - HALF));
        back.rotation.y = PI / 2;
        put(back);
      }
    }
    for (const m of k.pieces()) { if (m.material.name === 'floor' || m.material.name === 'wet') m.renderOrder = 2; put(m); yield; }
    if (scenery !== k) {
      const parts = [];
      for (const w of scenery.words || []) { const m = sign(w); put(m); }
      for (const m of scenery.pieces({ cast: false })) { parts.push(m); put(m); yield; }
      if (this.mirror) {
        // The polished floor: the same hall upside down beneath a slightly see-through surface.
        const under = new THREE.Group();
        parts.filter((m) => m.material.name !== 'ray' && m.material.name !== 'bloom').forEach((m) => { const c = new THREE.Mesh(m.geometry, m.material); under.add(c); });
        under.scale.y = -1;
        under.position.y = -0.06;
        put(under);
      }
    }
    const extra = new THREE.Group();
    if (seg.gate) this.gate(extra, seg, 15);
    if (seg.portal) this.door(extra, seg);
    put(extra);
    yield;

    for (const o of seg.obstacles) {
      const m = new THREE.Group();
      for (const q of this.block(id, o.type, o.wide)) { const c = new THREE.Mesh(q.geometry, q.material); c.castShadow = q.castShadow; c.receiveShadow = q.receiveShadow; c.renderOrder = q.renderOrder; m.add(c); }
      m.position.set(o.x, 0, -o.d);
      const text = BLOCKS[id].text;
      if (text && o.type === text[0] && (o.type === 'B' || o.wide)) {
        const t = new THREE.Mesh(plane, board(`b${text[1]}`, [text[1]], { w: Math.round(160 * (text[4] / text[5])), h: 160, bg: null, fg: '#ffffff', sizes: [text[5] > 1 ? 150 : 118] }, { lit: text[6], clear: true }));
        t.position.set(0, text[2], text[3]);
        t.scale.set(text[4], text[5], 1);
        m.add(t);
      }
      o.mesh = m;
      m.visible = !o.gone;
      put(m);
      yield;
    }
    for (const it of seg.items) {
      const m = new THREE.Group();
      if (it.kind === 'ai') {
        if (!this.orb) { const q = new Kit(); q.ball('glow', 0, 0, 0, 0.46, 0.46, 0.46, { c: '#ffb400', glow: 2.4, n: 20 }); q.shape('chrome', new THREE.TorusGeometry(0.86, 0.045, 10, 48), 0, 0, 0, { rx: 1.2, c: '#fff2cc' }); q.shape('chrome', new THREE.TorusGeometry(0.72, 0.03, 10, 48), 0, 0, 0, { rx: -0.9, ry: 0.5, c: '#fff2cc' }); this.orb = q.meshes(); }
        this.orb.forEach((q) => m.add(new THREE.Mesh(q.geometry, q.material)));
        const t = new THREE.Mesh(plane, board('ai', ['AI'], { w: 256, h: 256, bg: null, fg: '#141414', sizes: [190] }, { lit: 1.01, clear: true }));
        t.position.z = 0.5;
        t.scale.set(0.92, 0.92, 1);
        m.add(t);
      } else if (HELPS[it.kind]) {
        const [c, word] = HELPS[it.kind];
        this.shell ??= new Map();
        if (!this.shell.has(it.kind)) { const q = new Kit(); q.shape('chrome', new THREE.TorusGeometry(0.72, 0.06, 10, 40), 0, 0, 0, { c }); q.shape('chrome', new THREE.TorusGeometry(0.72, 0.035, 10, 40), 0, 0, 0, { ry: PI / 2, c }); q.cyl('glow', 0, 0, 0, 0.6, 0.07, { rx: PI / 2, c, glow: 1.25, n: 28 }); this.shell.set(it.kind, q.meshes()); }
        this.shell.get(it.kind).forEach((q) => m.add(new THREE.Mesh(q.geometry, q.material)));
        const t = new THREE.Mesh(plane, board(`h${it.kind}`, [word], { w: 256, h: 256, bg: null, fg: '#101114', sizes: [word.length > 3 ? 104 : 150] }, { lit: 1.01, clear: true }));
        t.position.z = 0.06;
        t.scale.set(1.1, 1.1, 1);
        m.add(t);
      } else {
        const t = new THREE.Mesh(plane, board(it.text, [it.text], { w: 640, h: 200, bg: '#141517', fg: '#ffc21a', sizes: [118], radius: 40, border: 12, edge: '#ffc21a' }, { lit: 2.2, clear: true }));
        t.scale.set(2.5, 0.78, 1);
        m.add(t);
      }
      m.position.set(it.x, it.y, -it.d);
      it.mesh = m;
      m.visible = !it.gone;
      put(m);
      m.matrixAutoUpdate = true;
      yield;
    }
    // Everything has now been drawn once, seen or not, so nothing waits to be uploaded at the next corner.
    yield;
    for (const m of fresh) m.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });
  }

  holes() { air.uHoles.value.forEach((h, i) => { const p = this.pits[i]; if (p) h.set(...p.v); else h.set(9e3, 9e3, 9e3, 9e3); }); }

  hall(k, seg, from, to) {
    const mid = -(from + to) / 2;
    const y = 7.5 + (seg.id % 2) * 0.03;
    k.box('metal', 0, y, mid, HALF * 2 + 9, 0.2, to - from, { c: '#1a1e24', b: 0 });
    for (let d = from + 2; d < to - 1; d += 5.2) {
      k.box('glow', 0, y - 0.16, -d, 2.6, 0.05, 0.22, { c: '#dcebff', glow: 9, b: 0 });
      k.box('metal', 0, y - 0.3, -d - 2.6, HALF * 2 + 6, 0.34, 0.2, { c: '#2a3038' });
      for (const s of [-1, 1]) { k.box('metal', s * 2.55, y - 0.55, -d - 1.2, 0.04, 0.95, 0.04, { c: '#6f7a85', b: 0 }); }
    }
    if (seg.gate) {
      // The way in: a concrete front with a lit frame
      const z = -13.6;
      for (const s of [-1, 1]) k.box('concrete', s * (HALF + 9.2), 5, z, 14, 10, 1.2, { c: '#7d8288' });
      k.box('concrete', 0, 9.2, z, HALF * 2 + 6, 3.4, 1.2, { c: '#7d8288' });
      for (const s of [-1, 1]) k.box('glow', s * (HALF + 2.15), 3.7, z + 0.62, 0.09, 7.4, 0.05, { c: '#ffb400', glow: 6, b: 0 });
      k.box('glow', 0, 7.44, z + 0.62, HALF * 2 + 4.4, 0.09, 0.05, { c: '#ffb400', glow: 6, b: 0 });
    }
  }

  gate(g, seg, d) {
    const c = CHAPTERS[seg.ci];
    if (c.id === 'kali') d = 12.9;
    const k = new Kit();
    const x = HALF + 0.95;
    const top = c.id === 'kali' ? 9.2 : 6.9;
    if (c.id !== 'kali') {
      for (const s of [-1, 1]) {
        for (const [a, b] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) k.cyl('metal', s * x + a, top / 2, -d + b, 0.05, top, { c: '#aeb5bb', n: 8 });
        for (let q = 0; q < 9; q += 1) { k.box('metal', s * x, 0.5 + q * 0.75, -d + 0.22, 0.52, 0.045, 0.03, { rz: q % 2 ? 0.8 : -0.8, c: '#aeb5bb', b: 0 }); k.box('metal', s * x + 0.22, 0.5 + q * 0.75, -d, 0.03, 0.045, 0.52, { rx: q % 2 ? 0.8 : -0.8, c: '#aeb5bb', b: 0 }); }
        k.box('concrete', s * x, 0.25, -d, 0.95, 0.5, 0.95, { c: '#c2beb4', grime: 0.25 });
      }
      for (const [a, b] of [[0, -0.22], [0, 0.22], [0.5, -0.22], [0.5, 0.22]]) k.cyl('metal', 0, top - 0.1 + a, -d + b, 0.05, x * 2 + 0.5, { rz: PI / 2, c: '#aeb5bb', n: 8 });
      for (let q = 0; q < 14; q += 1) k.box('metal', -x + 0.35 + q * ((x * 2 - 0.7) / 13), top + 0.15, -d + 0.22, 0.045, 0.68, 0.03, { rz: q % 2 ? 0.75 : -0.75, c: '#aeb5bb', b: 0 });
      for (const q of [-2.4, 0, 2.4]) k.box('glow', q, top + 0.75, -d + 0.7, 0.5, 0.05, 0.14, { c: '#fff2d8', glow: 3 });
    }
    k.box('metal', 0, top - 0.55, -d + 0.34, HALF * 2 + 0.5, 2.5, 0.1, { c: '#2a2d31' });
    k.meshes().forEach((m) => g.add(m));
    const t = new THREE.Mesh(plane, board(`g${c.id}`, [c.years, c.title], { w: 1024, h: 340, sizes: [92, 168], radius: 34, border: 14, bg: '#ffc21a', edge: '#17181a' }, { lit: c.id === 'college' || c.id === 'kali' || BARS[c.id] ? 1.02 : 0.28 }));
    t.position.set(0, top - 0.55, -d + 0.41);
    t.scale.set(HALF * 2 + 0.3, 2.39, 1);
    g.add(t);
  }

  // A door between worlds. Its frame belongs to this one, its light and its name to the next.
  door(g, seg) {
    const id = CHAPTERS[seg.ci].id;
    const n = (stageOf(seg.ci) + 1) % STAGES.length;
    const next = seg.last ? { title: 'התפקיד הבא', tone: '#fff0c8' } : { title: `שלב ${n + 1}: ${STAGES[n].title}`, tone: ['#fff0c8', '#9fc4ff', '#6fe9ff', '#ff86dd'][n] };
    const metal = id !== 'next';
    const body = metal ? ['hull', '#dfe4ea', '#3a4048'] : ['paint', '#f7f3ea', '#f7f3ea'];
    const d = new THREE.Group();
    d.position.z = -(seg.len + 0.5);
    const k = new Kit();
    k.box(metal ? 'hull' : 'wood', 0, -0.16, -3, 16, 0.32, 13, { c: metal ? '#59616b' : '#d8b48a' });
    for (const s of [-1, 1]) k.box(body[0], s * 2.75, 3.7, 0, 0.9, 7.4, 1, { c: body[1], b: 0.06 });
    k.box(body[0], 0, 7.75, 0, 6.6, 1, 1.1, { c: body[1], b: 0.06 });
    k.box(body[0], 0, 8.4, 0, 7.2, 0.28, 1.4, { c: body[1], b: 0.06 });
    const edge = metal ? ['glow', next.tone, 5] : ['chrome', '#ffc95a', 1];
    for (const s of [-1, 1]) k.box(edge[0], s * 2.27, 3.6, 0.52, 0.09, 7.2, 0.06, { c: edge[1], glow: edge[2] });
    k.box(edge[0], 0, 7.2, 0.52, 4.6, 0.09, 0.06, { c: edge[1], glow: edge[2] });
    k.quad('glow', 0, 3.6, -0.3, 4.6, 7.2, { c: next.tone, glow: 7 });
    k.shape('ray', plane, 0, 3.8, 0.7, { s: [13, 13, 1], c: next.tone, glow: 0.7 });
    for (let q = 0; q < 3; q += 1) k.box(metal ? 'hull' : 'concrete', 0, 0.05 + q * 0.1, 1.9 - q * 0.45, 6.6 - q * 0.4, 0.1, 1, { c: metal ? '#8f979f' : '#f1e8d6' });
    k.meshes().forEach((m) => d.add(m));
    const leaves = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 2.24, 0, 0.12);
      const l = new Kit();
      const [stuff, a, b] = metal ? ['hull', '#6d757e', '#8b939c'] : ['wood', '#8f3a1e', '#a34826'];
      l.box(stuff, -s * 1.12, 3.58, 0, 2.2, 7.1, 0.16, { c: a, b: 0.02 });
      for (const y of [1.7, 5.1]) { l.box(stuff, -s * 1.12, y, 0.1, 1.5, 2.5, 0.06, { c: b, b: 0.03 }); l.box(stuff, -s * 1.12, y, 0.13, 1.1, 2.1, 0.05, { c: a, b: 0.03 }); }
      l.tube('chrome', [[-s * 1.98, 3, 0.12], [-s * 1.98, 3, 0.28], [-s * 1.98, 3.9, 0.28], [-s * 1.98, 3.9, 0.12]], 0.035, { c: '#ffc95a', n: 8, steps: 16 });
      l.meshes().forEach((m) => p.add(m));
      p.userData.s = s;
      d.add(p);
      return p;
    });
    (this.leaves ??= new Map()).set(seg.id, leaves);
    const t = new THREE.Mesh(plane, board(`door${next.title}`, [next.title], { w: 1024, h: 220, sizes: [150], radius: 30, border: 12, bg: '#ffc21a' }, { lit: metal ? 1.02 : 0.5 }));
    t.position.set(0, 9.7, 0.4);
    t.scale.set(8.4, 1.8, 1);
    d.add(t);
    g.add(d);
  }

  // 0 closed, 1 open
  openDoor(id, k) { for (const p of this.leaves?.get(id) || []) { p.rotation.y = p.userData.s * k * 1.9; p.updateMatrix(); p.updateMatrixWorld(true); } }

  drop(seg) {
    this.todo = this.todo.filter((q) => q.id !== seg.id);
    const g = this.groups.get(seg.id);
    if (!g) return;
    this.scene.remove(g);
    const keep = new Set([plane, ...(this.orb || []).map((m) => m.geometry), ...[...(this.shell?.values() || [])].flatMap((l) => l.map((m) => m.geometry))]);
    for (const list of this.cache.values()) list.forEach((m) => keep.add(m.geometry));
    g.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
    this.groups.delete(seg.id);
    this.leaves?.delete(seg.id);
    this.pits = this.pits.filter((p) => p.id !== seg.id);
    this.holes();
  }

  clear() { for (const id of [...this.groups.keys()]) this.drop({ id }); }
}

// One of each kind of surface that only appears later, for the dress rehearsal.
export function samples() {
  const out = Object.values(PLACE).map((p) => p.ground).filter(Boolean).map(ground);
  for (const [k, o] of [['s1', { lit: 0.3 }], ['s2', { lit: 2 }], ['s3', { lit: 0.3, clear: true }], ['s4', { lit: 2, clear: true }]]) out.push(board(k, ['.'], { w: 8, h: 8 }, o));
  return out.map((m) => new THREE.Mesh(plane, m));
}
