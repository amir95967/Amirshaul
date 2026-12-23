// What each chapter looks like: the road, what stands beside it, and what blocks the way.
import * as THREE from 'three';
import { Builder, make, sign, plane, paint, INK } from './build.js';
import { CHAPTERS, FINALE } from './story.js';
import { LANE, HALF, rng } from './track.js';

export const FLOOR = -3.4; // the ground lies below the raised road
const Y = '#ffc926';
const W = '#ffffff';
const RED = '#e4442e';
const PI = Math.PI;

const LOOK = {
  school: { a: '#44474b', b: '#4d5055', mark: W, curbs: ['#2f6fde', W], side: '#b9b2a2' },
  army: { a: '#cda769', b: '#c39c5d', mark: '#e6cd9b', curbs: ['#f3ecdc', '#7f8752'], side: '#a98650' },
  college: { a: '#f4f1e8', b: '#e2ddcf', mark: null, curbs: ['#ff7a45', '#ff7a45'], side: '#0a2a30', keys: true },
  matrix: { a: '#eef1f2', b: '#dfe5e8', mark: '#8ab6d6', curbs: [INK, Y], side: '#9fb7c6' },
  kali: { a: '#30363d', b: '#383f47', mark: Y, curbs: [Y, '#1d2126'], side: '#1a1e23' },
  next: { a: W, b: '#fff3cf', mark: Y, curbs: [INK, INK], side: '#e0a50c' },
};
const styleOf = (ci) => (CHAPTERS[ci] || FINALE).id;

/* ------------------------------------------------------------ scenery -- */
// Windows on the wall that faces the road and on the wall that faces the runner.
function windows(b, s, x, y0, d, dep, w, h, rows, cols, col, off = 0.04) {
  const face = x - s * (dep / 2 + off);
  for (let r = 0; r < rows; r += 1) {
    const y = y0 + ((r + 0.5) * h) / rows;
    for (let c = 0; c < cols; c += 1) {
      b.add('quad', col, face, y, -(d - w / 2 + ((c + 0.5) * w) / cols), (w / cols) * 0.5, (h / rows) * 0.5, 1, { ry: (-s * PI) / 2, flat: true });
    }
    for (let c = 0; c < 3; c += 1) {
      b.add('quad', col, x - dep / 2 + ((c + 0.5) * dep) / 3, y, -d + w / 2 + off, (dep / 3) * 0.5, (h / rows) * 0.5, 1, { flat: true });
    }
  }
}

function tree(b, x, d, r, h, leaf = '#2f9a57') {
  b.add('cyl', '#7a4d2c', x, FLOOR + h / 2, -d, 0.36, h, 0.36);
  b.add('ball', leaf, x, FLOOR + h + r * 0.55, -d, r * 2, r * 1.7, r * 2, { ry: d });
  b.add('ball', leaf, x + r * 0.7, FLOOR + h + r * 0.15, -d + 0.5, r * 1.3, r * 1.1, r * 1.3, { ry: d * 2 });
}

const SCENE = {
  // Holon: housing blocks on stilts, solar water heaters on every roof, ficus trees
  school(b, r, s, from, to) {
    for (let d = from; d < to;) {
      const w = 9 + r() * 5;
      const h = 9 + Math.floor(r() * 4) * 3;
      const dep = 7 + r() * 3;
      const x = s * (HALF + 5.4 + dep / 2);
      const col = [W, '#fff1cc', '#ffe1a0', '#f6e9d8'][Math.floor(r() * 4)];
      for (const q of [-0.36, 0.36]) b.box('#e6d5ad', x - s * (dep / 2 - 0.6), FLOOR + 1.2, -(d + w / 2 + q * w), 0.6, 2.4, 0.6);
      b.box(col, x, FLOOR + 2.4 + h / 2, -(d + w / 2), dep, h, w, { line: 0.09 });
      windows(b, s, x, FLOOR + 2.6, d + w / 2, dep, w, h, Math.round(h / 3), 3, '#2b3f5c');
      for (let f = 0; f < h / 3 - 0.5; f += 1) if (r() < 0.6) b.box('#f0b429', x - s * (dep / 2 + 0.55), FLOOR + 3.1 + f * 3, -(d + w * (0.3 + r() * 0.4)), 1.1, 0.9, 2.4);
      for (let q = 0; q < 2; q += 1) {
        const z = -(d + w * (0.3 + q * 0.4));
        const top = FLOOR + 2.4 + h;
        b.add('cyl', W, x, top + 1.25, z, 0.8, 1.9, 0.8, { rz: PI / 2 });
        b.box('#24364f', x - s * 0.9, top + 0.55, z, 1.7, 0.1, 1.5, { rz: s * 0.7 });
      }
      d += w + 2.5 + r() * 2;
    }
    for (let d = from + 3; d < to; d += 11 + r() * 6) tree(b, s * (HALF + 2.6), d, 1.5 + r() * 0.5, 3.4 + r());
    for (let d = from + 8; d < to; d += 26) {
      b.add('cyl', INK, s * (HALF + 1), FLOOR + 4.6, -d, 0.16, 9.2, 0.16, { line: 0 });
      b.box(INK, s * (HALF + 0.2), FLOOR + 9.2, -d, 1.8, 0.14, 0.3, { line: 0 });
      b.box(W, s * (HALF - 0.4), FLOOR + 9.05, -d, 0.7, 0.14, 0.34);
    }
  },
  // The base: tents, cypresses, antennas, a water tower
  army(b, r, s, from, to, deep = false) {
    for (let d = from + 2; d < to; d += 9.5 + r() * 2) {
      if (r() < 0.72) {
        const x = s * (HALF + 7.2);
        b.add('prism', r() < 0.5 ? '#6b7339' : '#7d8547', x, FLOOR + 2.1, -(d + 3), 7, 4.2, 7, { ry: PI / 2, line: 0.08 });
        b.add('quad', '#2c3018', x - s * 3.55, FLOOR + 1.2, -(d + 3), 1.5, 2.4, 1, { ry: (-s * PI) / 2, flat: true });
      } else {
        const x = s * (HALF + 7.5);
        for (const [q, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('#8a6a3c', x + q * 1.3, FLOOR + 3.4, -(d + 3) + z * 1.3, 0.26, 6.8, 0.26);
        b.add('cyl', '#b9c1a0', x, FLOOR + 8, -(d + 3), 4.2, 2.8, 4.2, { line: 0.08 });
        b.add('cone', '#6b7339', x, FLOOR + 10, -(d + 3), 4.8, 1.4, 4.8, { line: 0.08 });
      }
    }
    for (let d = from; d < to; d += 5.5 + r() * 3) b.add('cone', '#3f6b45', s * (HALF + 2.1 + r() * 0.7), FLOOR + 3.6, -d, 1.7, 7.2 + r() * 2, 1.7);
    for (let d = from + 14; d < to; d += 38) {
      const x = s * (HALF + 14);
      b.box(RED, x, FLOOR + 9, -d, 0.5, 18, 0.5);
      for (let q = 0; q < 4; q += 1) b.box(W, x, FLOOR + 3 + q * 4.4, -d, 0.54, 1.9, 0.54, { line: 0 });
      b.add('dome', W, x - s * 0.9, FLOOR + 13, -d, 3, 2, 3, { rz: s * 1.2 });
    }
    for (let d = from + 4; d < to; d += 13) for (let q = 0; q < 3; q += 1) b.add('ball', '#e3cf9f', s * (HALF + 1.1), FLOOR + 0.5 + (q === 2 ? 0.8 : 0), -(d + (q === 2 ? 0.9 : q * 1.8)), 1, 0.9, 1.9);
    if (deep) for (let d = from; d < to - 8; d += 30) b.add('cone', '#e8cd97', s * (HALF + 34), FLOOR + 5, -d, 44, 12 + r() * 9, 38, { line: 0 });
  },
  // Evening at college: screens full of code, braces, towers of books
  college(b, r, s, from, to) {
    const code = [Y, '#ff7a45', W, '#7fd6c2'];
    for (let d = from + 2; d < to;) {
      const w = 7 + r() * 4;
      const h = 5.5 + r() * 3.5;
      const x = s * (HALF + 5.6 + r() * 3);
      const y = 1.2 + r() * 2.5;
      const z = -(d + w / 2);
      const ry = -s * (PI / 2 - 0.5);
      const at = (u, v, k = 0) => [x + Math.cos(ry) * u + Math.sin(ry) * k, y + v, z - Math.sin(ry) * u + Math.cos(ry) * k];
      b.box('#0a2a30', x, (y + FLOOR) / 2 - h * 0.2, z, 0.5, y - FLOOR, 0.5);
      b.box(W, x, y + h / 2, z, w, h, 0.5, { ry, line: 0.09 });
      b.add('quad', '#0b2329', ...at(0, h / 2, 0.27), w - 0.8, h - 0.8, 1, { ry, flat: true });
      const rows = Math.floor((h - 1.4) / 0.72);
      for (let q = 0; q < rows; q += 1) {
        let u = -w / 2 + 0.9 + (q % 4) * 0.55;
        for (let k = 0; k < 3; k += 1) {
          const len = 0.6 + r() * 1.7;
          if (u + len > w / 2 - 0.7) break;
          b.add('quad', code[Math.floor(r() * 4)], ...at(u + len / 2, h - 1 - q * 0.72, 0.3), len, 0.3, 1, { ry, flat: true });
          u += len + 0.35;
        }
      }
      d += w + 1.5 + r() * 2;
    }
    for (let d = from + 6; d < to; d += 12 + r() * 5) {
      const x = s * (HALF + 2.4);
      let y = FLOOR;
      for (let q = 0; q < 5 + r() * 4; q += 1) { b.box([Y, '#ff7a45', W, '#3ea08e', '#d8573b'][q % 5], x + (r() - 0.5) * 0.4, y + 0.35, -d, 1.9, 0.7, 1.4, { ry: (r() - 0.5) * 0.7 }); y += 0.7; }
    }
  },
  // Business district: white and glass towers
  matrix(b, r, s, from, to) {
    for (let d = from; d < to;) {
      const w = 9 + r() * 6;
      const h = 18 + r() * 22;
      const dep = 9 + r() * 4;
      const x = s * (HALF + 5 + dep / 2);
      const glass = r() < 0.5;
      b.box(glass ? '#2f7fc4' : W, x, FLOOR + h / 2, -(d + w / 2), dep, h, w, { line: 0.1 });
      for (let y = 2.4; y < h - 1; y += 2.7) b.box(glass ? '#bfe2f7' : '#4b9bd6', x, FLOOR + y, -(d + w / 2), dep + 0.14, 1.15, w + 0.14, { line: 0 });
      b.box(glass ? W : '#2f7fc4', x, FLOOR + h + 0.6, -(d + w / 2), dep * 0.55, 1.2, w * 0.55);
      if (r() < 0.4) b.box(Y, x - s * (dep / 2 + 0.2), FLOOR + h * 0.62, -(d + w / 2), 0.3, 4.4, w * 0.5);
      d += w + 2 + r() * 3;
    }
    for (let d = from + 4; d < to; d += 9 + r() * 4) {
      b.box(W, s * (HALF + 2), FLOOR + 1.5, -d, 1.7, 3, 1.7);
      b.add('ball', '#3aa66a', s * (HALF + 2), FLOOR + 4, -d, 2.4, 2.8, 2.4, { ry: d });
    }
  },
  // The server room at night: racks, status lights, trays of yellow cable overhead
  kali(b, r, s, from, to, deep = false) {
    for (let d = from; d < to; d += 3.3) {
      const h = 9.5 + (Math.floor(d / 3.3) % 4 === 0 ? 1.4 : 0);
      const x = s * (HALF + 3.2);
      b.box('#262c34', x, FLOOR + h / 2, -(d + 1.6), 2.8, h, 3, { line: 0.07, ink: '#07090b' });
      for (let q = 0; q < 8; q += 1) {
        const y = FLOOR + 3.7 + q * 0.72;
        if (y > FLOOR + h - 0.4) break;
        b.add('quad', '#3a434e', x - s * 1.46, y, -(d + 1.6), 2.5, 0.5, 1, { ry: (-s * PI) / 2, flat: true });
        for (let k = 0; k < 3; k += 1) if (r() < 0.75) b.add('quad', r() < 0.72 ? Y : r() < 0.7 ? '#7fe3a8' : RED, x - s * 1.5, y, -(d + 0.75 + k * 0.36), 0.2, 0.2, 1, { ry: (-s * PI) / 2, flat: true });
      }
    }
    for (let d = from + 5; d < to; d += 11) {
      if (s < 0) {
        b.box('#4a545f', 0, 7.4, -d, HALF * 2 + 8, 0.25, 1.5, { ink: '#07090b' });
        for (let q = 0; q < 3; q += 1) b.add('cyl', [Y, W, Y][q], 0, 7.68, -d - 0.45 + q * 0.45, 0.32, HALF * 2 + 8, 0.32, { rz: PI / 2, line: 0.03 });
      }
      b.add('cyl', Y, s * (HALF + 1.7), 4.6, -d, 0.26, 5.6, 0.26, { line: 0.04 });
    }
    if (deep) for (let d = from + 8; d < to; d += 13) b.box('#1a1f26', s * (HALF + 12), FLOOR + 8, -d, 10, 16 + r() * 8, 11, { line: 0.07, ink: '#07090b' });
  },
  next(b, r, s, from, to) {
    for (let d = from; d < to; d += 7.5) {
      const h = 5 + (d - from) * 0.12;
      const x = s * (HALF + 2.4);
      b.add('cyl', W, x, FLOOR + h / 2 + 1, -d, 1.5, h + 2, 1.5, { line: 0.07 });
      b.box(INK, x, FLOOR + h + 2.2, -d, 2.2, 0.5, 2.2, { line: 0 });
      b.add('orb', RED, x, FLOOR + h + 3.3, -d, 1.6, 1.6, 1.6);
    }
    for (let d = from; d < to; d += 16) b.add('ball', W, s * (HALF + 15 + r() * 8), FLOOR + 3 + r() * 3, -d, 14, 7, 10, { ry: d, line: 0.1 });
  },
};

/* --------------------------------------------------------------- road -- */
function deck(b, look, from, to, gaps, open = Infinity) {
  const slab = look.keys ? 2.4 : 4;
  const cuts = gaps.map((g) => [g.d0, g.d1]);
  let n = Math.floor(from / slab);
  for (let a = n * slab; a < to; a += slab, n += 1) {
    let lo = Math.max(a, from);
    let hi = Math.min(a + slab, to);
    for (const [g0, g1] of cuts) {
      if (lo >= g0 && hi <= g1) { lo = hi; break; }
      if (lo < g0 && hi > g0) hi = g0;
      if (lo < g1 && hi > g1 && lo >= g0) lo = g1;
    }
    if (hi - lo < 0.05) continue;
    const mid = -(lo + hi) / 2;
    const long = hi - lo;
    const col = n % 2 ? look.a : look.b;
    if (look.keys) {
      for (const l of [-1, 0, 1]) b.box((n + l) % 2 ? look.a : look.b, l * LANE, -0.3, mid, LANE - 0.14, 0.6, long - 0.14, { line: 0.05 });
      b.box(look.side, 0, -1, mid, HALF * 2 - 0.3, 0.8, long, { line: 0 });
    } else {
      b.box(col, 0, -0.4, mid, HALF * 2, 0.8, long, { line: 0 });
      if (look.mark && n % 2) for (const l of [-0.5, 0.5]) b.add('quad', look.mark, l * LANE, 0.012, mid, 0.13, long * 0.62, 1, { rx: -PI / 2, flat: true });
    }
    if (lo < open) for (const s of [-1, 1]) {
      const half = (Math.min(hi, open) - lo) / 2;
      for (let q = 0; q < 2; q += 1) b.box(look.curbs[(q + n) % 2], s * (HALF + 0.16), 0.02, -(lo + half * (q + 0.5)), 0.42, 0.5, half, { line: 0.035 });
    }
  }
  for (const [g0, g1] of cuts) {
    for (const d of [g0 - 0.3, g1 + 0.3]) b.box(Y, 0, 0.02, -d, HALF * 2 - 0.3, 0.05, 0.42, { line: 0.02 });
    for (const d of [g0 - 0.3, g1 + 0.3]) for (let q = -3; q <= 3; q += 1) b.box(INK, q * 0.95, 0.05, -d, 0.45, 0.02, 0.42, { line: 0 });
  }
  for (let d = Math.ceil(from / 13) * 13; d < to; d += 13) {
    if (cuts.some(([g0, g1]) => d > g0 - 1.5 && d < g1 + 1.5)) continue;
    b.box(look.side, 0, (FLOOR - 0.8) / 2, -d, HALF * 1.5, -FLOOR - 0.8, 1.5);
  }
}

// The board at a corner: big arrows, so there is never a doubt which way to swipe.
function corner(b, look, len, dir) {
  const z = -(len + HALF + 0.35);
  b.box(INK, 0, 1.5, z, HALF * 2 + 0.6, 3, 0.4, { line: 0 });
  b.box(Y, 0, 1.5, z + 0.12, HALF * 2 + 0.2, 2.6, 0.4, { line: 0 });
  for (let q = -1; q <= 1; q += 1) {
    const x = q * 2.2;
    for (const v of [-1, 1]) b.box(INK, x - dir * 0.02, 1.5 + v * 0.44, z + 0.36, 1.35, 0.42, 0.06, { rz: -dir * v * 0.76, line: 0 });
  }
  const x = -dir * (HALF + 0.2);
  b.box(look.curbs[0], x, 0.5, -len, 0.5, 1.4, HALF * 2, { line: 0.05 });
}

/* ---------------------------------------------------------- obstacles -- */
// L jump over (under 1 m), H slide under (opening of 1.15 m), B go around
const stripes = (b, y, h, w, z = 0) => {
  b.box(W, 0, y, z, w, h, 0.32);
  const n = Math.round(w / 0.9);
  for (let q = 0; q < n; q += 1) if (q % 2 === 0) b.box(RED, -w / 2 + (q + 0.5) * (w / n), y, z, w / n, h + 0.02, 0.35, { line: 0 });
};
const posts = (b, w, h, col) => { for (const s of [-1, 1]) b.box(col, (s * w) / 2, h / 2, 0, 0.26, h, 0.4); };

const BLOCKS = {
  school: {
    L(b, w) {
      const n = Math.max(1, Math.round(w / 2.1));
      for (let q = 0; q < n; q += 1) {
        const x = -w / 2 + (q + 0.5) * (w / n);
        b.box('#d8894a', x, 0.78, 0, w / n - 0.2, 0.14, 0.95);
        for (const s of [-1, 1]) b.box('#8b949c', x + s * (w / n / 2 - 0.32), 0.38, 0, 0.12, 0.76, 0.8);
        b.box(RED, x - 0.25, 0.92, 0, 0.6, 0.14, 0.45);
        b.box('#2f6fde', x + 0.3, 0.9, 0.1, 0.5, 0.1, 0.4, { ry: 0.4 });
      }
    },
    H(b, w) { posts(b, w, 2.7, '#8b949c'); stripes(b, 1.5, 0.5, w); b.box('#2f6fde', 0, 2.35, 0, w, 0.9, 0.2); },
    B(b) {
      b.box('#2f9a57', 0, 1.05, 0, 2, 1.7, 1.5, { line: 0.07 });
      b.box('#24794a', 0, 2.05, 0, 2.14, 0.3, 1.64, { line: 0.06 });
      b.box(W, 0, 1.15, 0.78, 0.9, 0.7, 0.04, { line: 0.03 });
      for (const s of [-1, 1]) b.add('cyl', INK, s * 0.7, 0.18, 0.5, 0.36, 0.2, 0.36, { rz: PI / 2 });
    },
  },
  army: {
    L(b, w) {
      const n = Math.max(1, Math.round(w / 2.2));
      for (let q = 0; q < n; q += 1) {
        const x = -w / 2 + (q + 0.5) * (w / n);
        b.box('#cfd2cb', x, 0.18, 0, w / n - 0.1, 0.36, 1);
        b.box('#cfd2cb', x, 0.55, 0, w / n - 0.1, 0.55, 0.5);
        b.box(RED, x, 0.6, 0.27, w / n - 0.7, 0.22, 0.04, { line: 0 });
      }
    },
    H(b, w) {
      posts(b, w, 2.8, '#8a6a3c');
      b.box('#6b7339', 0, 2.1, 0, w, 1.4, 0.3);
      for (let q = 0; q < w * 1.6; q += 1) b.add('ball', q % 3 ? '#87904f' : '#4c5327', -w / 2 + 0.4 + (q / 1.6) * 0.93, 1.55 + (q % 3) * 0.45, 0.2, 0.7, 0.42, 0.2, { line: 0 });
      stripes(b, 1.38, 0.24, w, 0.1);
    },
    B(b) {
      b.box('#6b7339', 0, 0.65, 0, 2, 1.3, 1.3, { line: 0.06 });
      b.box('#7d8547', 0.1, 1.85, 0, 1.75, 1.1, 1.2, { ry: 0.12, line: 0.06 });
      b.box(Y, 0, 0.65, 0.67, 1.1, 0.34, 0.04, { line: 0 });
      b.box(W, 0.1, 1.85, 0.66, 0.8, 0.26, 0.04, { ry: 0.12, line: 0 });
    },
  },
  college: {
    // Bugs
    L(b, w) {
      const n = Math.max(1, Math.round(w / 2.2));
      for (let q = 0; q < n; q += 1) {
        const x = -w / 2 + (q + 0.5) * (w / n);
        b.add('orb', RED, x, 0.42, 0, 1.6, 0.95, 1.15, { line: 0.06 });
        b.box(INK, x, 0.5, 0, 0.07, 0.92, 1.1, { line: 0 });
        b.add('orb', INK, x, 0.4, 0.62, 0.8, 0.6, 0.5, { line: 0 });
        for (const s of [-1, 1]) {
          b.add('ball', W, x + s * 0.2, 0.52, 0.85, 0.24, 0.26, 0.12, { line: 0 });
          b.add('ball', INK, x + s * 0.45, 0.72, 0.28, 0.32, 0.2, 0.3, { line: 0 });
          for (const z of [-0.35, 0, 0.35]) b.box(INK, x + s * 0.86, 0.2, z, 0.5, 0.08, 0.09, { rz: -s * 0.6, line: 0 });
        }
      }
    },
    H(b, w) {
      posts(b, w, 2.8, '#ff7a45');
      b.box('#0b2329', 0, 2.05, 0, w, 1.45, 0.3, { line: 0.07 });
      for (let q = 0; q < 3; q += 1) b.add('quad', [Y, W, '#7fd6c2'][q], (q - 1) * w * 0.12, 2.42 - q * 0.36, 0.18, w * (0.62 - q * 0.12), 0.17, 1, { flat: true });
      stripes(b, 1.36, 0.22, w, 0.02);
    },
    B(b) {
      b.box(W, 0, 1.5, 0, 2.05, 1.7, 0.5, { line: 0.07 });
      b.add('quad', RED, 0, 1.55, 0.27, 1.75, 1.3, 1, { flat: true });
      b.box('#cfd6d8', 0, 0.42, 0, 0.36, 0.7, 0.36);
      b.box('#cfd6d8', 0, 0.09, 0, 1.3, 0.18, 0.9);
    },
    text: ['404', 1.55, 0.29, 1.5, 0.95],
  },
  matrix: {
    L(b, w) {
      const n = Math.max(1, Math.round(w / 2.2));
      for (let q = 0; q < n; q += 1) {
        const x = -w / 2 + (q + 0.5) * (w / n);
        b.box('#5b6670', x, 0.38, 0, w / n - 0.3, 0.72, 0.95);
        b.box('#39424a', x, 0.8, -0.1, w / n - 0.6, 0.12, 0.6);
        b.box(W, x, 0.42, 0.62, w / n - 1, 0.05, 0.6, { rx: 0.2 });
        b.box(RED, x + w / n / 2 - 0.45, 0.6, 0.49, 0.22, 0.14, 0.04, { line: 0 });
      }
    },
    H(b, w) { posts(b, w, 2.9, '#39424a'); b.box('#2f7fc4', 0, 2.2, 0, w, 1.25, 0.3, { line: 0.07 }); stripes(b, 1.4, 0.32, w); b.box(W, 0, 2.25, 0.17, w * 0.55, 0.5, 0.03, { line: 0 }); },
    B(b) {
      b.box('#39424a', 0, 1.45, 0, 1.95, 2.9, 1.3, { line: 0.07 });
      for (let q = 0; q < 5; q += 1) { b.box('#66727d', 0, 0.42 + q * 0.52, 0.67, 1.6, 0.36, 0.04, { line: 0 }); b.box(q % 2 ? Y : RED, 0.58, 0.42 + q * 0.52, 0.7, 0.2, 0.14, 0.04, { line: 0 }); }
    },
  },
  kali: {
    // Loose cables, phishing hooks, firewalls
    L(b, w) {
      const n = Math.round(w / 0.85);
      for (let q = 0; q < n; q += 1) b.add('arc', [Y, W, RED][q % 3], -w / 2 + (q + 0.5) * (w / n), 0.02, (q % 2) * 0.3 - 0.15, 1.7, 1.55 + (q % 2) * 0.25, 2.4, { ry: 0.35 * (q % 2 ? 1 : -1), line: 0.05 });
    },
    H(b, w) {
      posts(b, w, 3, '#5b6670');
      b.box('#5b6670', 0, 3, 0, w + 0.3, 0.24, 0.4);
      const n = Math.max(1, Math.round(w / 2.3));
      for (let q = 0; q < n; q += 1) {
        const x = -w / 2 + (q + 0.5) * (w / n);
        b.box(W, x, 1.72, 0, w / n - 0.35, 1.05, 0.22, { line: 0.07 });
        for (const s of [-1, 1]) b.box(INK, x + s * (w / n) * 0.19, 1.95, 0.13, (w / n) * 0.44, 0.07, 0.02, { rz: s * 0.42, line: 0 });
        b.box(RED, x, 1.55, 0.13, 0.36, 0.36, 0.03, { rz: PI / 4, line: 0 });
        b.add('arc', '#c9d2da', x, 2.35, 0, 0.6, 0.6, 1, { line: 0.03 });
        b.box('#c9d2da', x, 2.75, 0, 0.06, 0.5, 0.06, { line: 0.02 });
      }
    },
    B(b) {
      b.box('#f3d9c0', 0, 1.4, 0, 2, 2.8, 0.7, { line: 0.07 });
      for (let q = 0; q < 7; q += 1) for (let k = 0; k < 3; k += 1) {
        const x = -0.95 + (k + 0.5) * 0.633 + (q % 2 ? 0.16 : -0.16);
        const cw = Math.min(0.56, (0.97 - Math.abs(x)) * 2);
        if (cw > 0.12) b.box((q + k) % 3 ? RED : '#c4351f', x, 0.24 + q * 0.39, 0.02, cw, 0.31, 0.74, { line: 0 });
      }
    },
  },
};

/* --------------------------------------------------------- the world -- */
export class World {
  constructor(scene) {
    this.scene = scene;
    this.groups = new Map();
    this.cache = new Map();
    this.labels = new Map();
  }

  // Obstacle shapes are made once per chapter and reused.
  block(id, type, wide) {
    const key = id + type + wide;
    if (!this.cache.has(key)) {
      const kit = BLOCKS[id];
      const b = new Builder(3000);
      kit[type](b, wide ? HALF * 2 - 0.2 : LANE - 0.12);
      this.cache.set(key, b.geometry());
    }
    return this.cache.get(key);
  }

  label(key, ...args) {
    if (!this.labels.has(key)) this.labels.set(key, sign(...args));
    return this.labels.get(key);
  }

  add(seg) {
    const id = styleOf(seg.ci);
    const look = LOOK[id];
    const g = new THREE.Group();
    g.position.set(seg.ox, 0, seg.oz);
    g.rotation.y = (seg.heading * PI) / 2;
    const r = rng(seg.id * 977 + 13);
    const b = new Builder(60000);
    const first = seg.id === 0;
    const from = first ? -46 : HALF;
    const to = seg.turn ? seg.len + HALF : seg.len + 10;
    deck(b, look, from, to, seg.gaps, seg.turn ? seg.len - HALF : Infinity);

    for (const s of [-1, 1]) {
      const begin = first ? -44 : 9;
      const end = s === seg.turn ? seg.len - 30 : seg.last ? seg.len - 12 : seg.len + 22;
      // The side that looks back at the road we came from stays free of anything deep.
      SCENE[id](b, r, s, begin, end, s !== -seg.heading);
    }
    if (seg.turn) {
      corner(b, look, seg.len, seg.turn);
      // Something to run towards: one more stretch of scenery behind the arrows.
      const m = new Builder(16000);
      SCENE[id](m, r, 1, 0, 17);
      const back = new THREE.Mesh(m.geometry(), paint);
      back.position.set(-seg.turn * 7, 0, -(seg.len + HALF + 4.5));
      back.rotation.y = PI / 2;
      g.add(back);
    }
    const mesh = new THREE.Mesh(b.geometry(), paint);
    mesh.frustumCulled = false;
    g.add(mesh);

    if (seg.gate) this.gate(g, seg, 15);
    if (seg.last) this.door(g, seg);

    for (const o of seg.obstacles) {
      const m = new THREE.Mesh(this.block(id, o.type, o.wide), paint);
      m.position.set(o.x, 0, -o.d);
      const text = BLOCKS[id].text;
      if (o.type === 'B' && text) {
        const t = new THREE.Mesh(plane, this.label(`b${text[0]}`, [text[0]], { w: 256, h: 160, bg: null, fg: W, sizes: [150] }));
        t.position.set(0, text[1], text[2]);
        t.scale.set(text[3], text[4], 1);
        m.add(t);
      }
      o.mesh = m;
      g.add(m);
    }
    for (const it of seg.items) {
      const m = new THREE.Group();
      if (it.kind === 'ai') {
        m.add(make((q) => { q.add('orb', Y, 0, 0, 0, 1.35, 1.35, 1.35, { line: 0.08 }); q.add('ring', W, 0, 0, 0, 2.1, 2.1, 1.3, { rx: 1.2, line: 0.05 }); }));
        const t = new THREE.Mesh(plane, this.label('ai', ['AI'], { w: 256, h: 256, bg: null, sizes: [190] }));
        t.position.z = 0.75;
        t.scale.set(1.1, 1.1, 1);
        m.add(t);
      } else {
        const t = new THREE.Mesh(plane, this.label(it.text, [it.text], { w: 512, h: 190, bg: W, sizes: [112], radius: 34, border: 16 }));
        t.scale.set(2.5, 0.93, 1);
        m.add(t);
      }
      m.position.set(it.x, it.y, -it.d);
      it.mesh = m;
      g.add(m);
    }
    g.updateMatrixWorld(true);
    this.groups.set(seg.id, g);
    this.scene.add(g);
  }

  gate(g, seg, d) {
    const c = CHAPTERS[seg.ci] || FINALE;
    g.add(make((b) => {
      for (const s of [-1, 1]) {
        b.box(W, s * (HALF + 0.75), 1.9, -d, 0.9, 10.6, 0.9, { line: 0.08 });
        for (let q = 0; q < 5; q += 1) b.box(INK, s * (HALF + 0.75), -2 + q * 2.1, -d, 0.94, 0.7, 0.94, { line: 0 });
      }
      b.box(INK, 0, 6.1, -d - 0.25, HALF * 2 + 3.4, 3.3, 0.4, { line: 0 });
    }));
    const t = new THREE.Mesh(plane, this.label(`g${c.id}`, [c.years, c.title], { w: 1024, h: 330, sizes: [104, 160], radius: 30, border: 18 }));
    t.position.set(0, 6.1, -d);
    t.scale.set(HALF * 2 + 3.2, 3.32, 1);
    g.add(t);
  }

  door(g, seg) {
    const z = -(seg.len + 0.5);
    const d = new THREE.Group();
    d.position.z = z;
    d.add(make((b) => {
      b.add('cyl', W, 0, 4.5, -4, 21, 0.4, 21, { rx: PI / 2, line: 0.14 });
      for (let q = 0; q < 16; q += 1) b.box(q % 2 ? W : INK, Math.cos((q / 16) * PI * 2) * 14.6, 4.5 + Math.sin((q / 16) * PI * 2) * 14.6, -4.4, 5.6, 0.9, 0.2, { rz: (q / 16) * PI * 2, line: 0 });
      b.box(INK, 0, 3.6, -0.3, 6.2, 7.6, 0.5, { line: 0 });
      b.box(Y, 0, 3.55, -0.2, 5.4, 7.1, 0.5, { line: 0 });
      b.box('#fffbe9', 0, 3.2, -0.12, 4.3, 6.4, 0.5, { line: 0, flat: true });
    }));
    this.leaves = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 2.15, 0, 0.2);
      p.add(make((b) => {
        b.box('#e4442e', -s * 1.07, 3.2, 0, 2.1, 6.4, 0.22, { line: 0.05 });
        for (const y of [1.6, 4.6]) b.box('#c4351f', -s * 1.07, y, 0.12, 1.4, 2.2, 0.06, { line: 0.03 });
        b.add('ball', Y, -s * 1.86, 3, 0.24, 0.34, 0.34, 0.34);
      }));
      p.userData.s = s;
      d.add(p);
      return p;
    });
    const t = new THREE.Mesh(plane, this.label('door', ['התפקיד הבא'], { w: 1024, h: 230, sizes: [160], radius: 30, border: 18 }));
    t.position.set(0, 8.7, 0.25);
    t.scale.set(8.4, 1.9, 1);
    d.add(t);
    g.add(d);
  }

  // 0 closed, 1 open
  openDoor(k) { for (const p of this.leaves || []) p.rotation.y = p.userData.s * k * 1.9; }

  drop(seg) {
    const g = this.groups.get(seg.id);
    if (!g) return;
    this.scene.remove(g);
    const keep = new Set([...this.cache.values(), plane]);
    g.traverse((o) => { if (o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
    this.groups.delete(seg.id);
  }

  clear() { for (const id of [...this.groups.keys()]) this.drop({ id }); }
}
