// Builds shapes with softly rounded edges and real-world texture scale, and merges them by material.
import * as THREE from 'three';
import { mat, METRES } from './mats.js';

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3(1, 1, 1);
const V = new THREE.Vector3();
const colours = new Map();
const rgb = (hex) => {
  if (!colours.has(hex)) { const c = new THREE.Color(hex); colours.set(hex, [c.r, c.g, c.b]); }
  return colours.get(hex);
};
const WHITE = [1, 1, 1];

// Corners of a box, face by face: normal, across, up.
const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const UV4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// Which face corners meet along each edge and at each corner of the box.
const SEAMS = (() => {
  const at = FACES.map(([n, u, v]) => UV4.map(([a, b]) => [0, 1, 2].map((k) => n[k] + u[k] * a + v[k] * b)));
  const same = (p, q) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
  const tris = [];
  const facing = (ids) => {
    const c = ids.map(([f, i]) => at[f][i].map((x, k) => x * 0.9 + FACES[f][0][k] * 0.1));
    const e = c[1].map((x, k) => x - c[0][k]);
    const g = c[2].map((x, k) => x - c[0][k]);
    const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    return n[0] * c[0][0] + n[1] * c[0][1] + n[2] * c[0][2] > 0 ? ids : [ids[0], ids[2], ids[1]];
  };
  for (let f = 0; f < 6; f += 1) for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    for (let g = f + 1; g < 6; g += 1) {
      const a = at[g].findIndex((p) => same(p, at[f][i]));
      const b = at[g].findIndex((p) => same(p, at[f][j]));
      if (a >= 0 && b >= 0) { tris.push(facing([[f, i], [f, j], [g, a]]), facing([[f, j], [g, b], [g, a]])); }
    }
  }
  for (let i = 0; i < 4; i += 1) for (const f of [0, 1]) {
    const p = at[f][i];
    const rest = [2, 3, 4, 5].flatMap((g) => at[g].map((q, k) => (same(p, q) ? [g, k] : null))).filter(Boolean);
    tris.push(facing([[f, i], rest[0], rest[1]]));
  }
  return tris.map((t) => t.map(([f, i]) => f * 4 + i));
})();

export class Kit {
  constructor() { this.parts = new Map(); }

  // A sign with words on it; the world hangs it up once the piece is built.
  say(o) { (this.words ??= []).push(o); return this; }

  part(name) {
    if (!this.parts.has(name)) this.parts.set(name, { p: [], n: [], t: [], c: [], i: [] });
    return this.parts.get(name);
  }

  static at(x, y, z, o = {}) {
    Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ'));
    return M.compose(P.set(x, y, z), Q, S);
  }

  // o: c colour, b rounding, glow brightness, grime darkens the foot, faces to skip, uv stretch
  box(name, x, y, z, w, h, d, o = {}) {
    Kit.at(x, y, z, o);
    const a = this.part(name);
    const c = o.c ? rgb(o.c) : WHITE;
    const glow = o.glow || 1;
    const m = (o.m || METRES[name] || 1);
    const r = Math.min(o.b ?? 0.03, w * 0.45, h * 0.45, d * 0.45);
    const half = [w / 2, h / 2, d / 2];
    const base = a.p.length / 3;
    const e = M.elements;
    const ox = o.u ?? (o.fit ? 0 : x + z);
    for (const [n, u, v] of FACES) {
      const W = Math.abs(u[0]) * w + Math.abs(u[2]) * d;
      const H = Math.abs(v[1]) * h + Math.abs(v[2]) * d;
      for (const [s, t] of UV4) {
        const q = [0, 1, 2].map((k) => n[k] * half[k] + (u[k] * s + v[k] * t) * (half[k] - r));
        V.set(q[0], q[1], q[2]).applyMatrix4(M);
        a.p.push(V.x, V.y, V.z);
        a.n.push(e[0] * n[0] + e[4] * n[1] + e[8] * n[2], e[1] * n[0] + e[5] * n[1] + e[9] * n[2], e[2] * n[0] + e[6] * n[1] + e[10] * n[2]);
        if (o.fit) a.t.push((s + 1) / 2 * (o.fit[0] || 1), (t + 1) / 2 * (o.fit[1] || 1));
        else a.t.push((ox + (s * W) / 2) / m, ((o.v ?? y) + (t * H) / 2) / m);
        const g = (o.grime && q[1] < 0 ? 1 - o.grime : 1) * glow;
        a.c.push(c[0] * g, c[1] * g, c[2] * g);
      }
    }
    for (let f = 0; f < 6; f += 1) { if (o.skip?.includes(f)) continue; const k = base + f * 4; a.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    if (r > 0.004 && !o.skip) for (const [i, j, k] of SEAMS) a.i.push(base + i, base + j, base + k);
    return this;
  }

  // Anything three.js can make, placed and coloured. uv: how many metres of texture it carries.
  shape(name, geo, x, y, z, o = {}) {
    Kit.at(x, y, z, o);
    if (o.s) M.scale(V.set(o.s[0], o.s[1], o.s[2]));
    const a = this.part(name);
    const g = geo;
    const c = o.c ? rgb(o.c) : WHITE;
    const glow = o.glow || 1;
    const base = a.p.length / 3;
    const nm = new THREE.Matrix3().getNormalMatrix(M);
    const { position, normal, uv } = g.attributes;
    const [U, W] = o.uv || [1, 1];
    for (let i = 0; i < position.count; i += 1) {
      V.fromBufferAttribute(position, i).applyMatrix4(M);
      a.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      a.n.push(V.x, V.y, V.z);
      a.t.push(uv ? uv.getX(i) * U : 0, uv ? uv.getY(i) * W : 0);
      a.c.push(c[0] * glow, c[1] * glow, c[2] * glow);
    }
    if (g.index) for (let i = 0; i < g.index.count; i += 1) a.i.push(base + g.index.getX(i));
    else for (let i = 0; i < position.count; i += 1) a.i.push(base + i);
    return this;
  }

  cyl(name, x, y, z, r, h, o = {}) {
    const n = o.n || 14;
    const top = o.top ?? r;
    const key = `c${n}|${(top / r).toFixed(2)}|${o.open ? 1 : 0}`;
    if (!cache.has(key)) cache.set(key, new THREE.CylinderGeometry(top / r, 1, 1, n, 1, !!o.open));
    const m = METRES[name] || 1;
    return this.shape(name, cache.get(key), x, y, z, { ...o, s: [r, h, r], uv: [(Math.PI * 2 * r) / m, h / m] });
  }

  ball(name, x, y, z, rx, ry, rz, o = {}) {
    const key = `b${o.n || 14}`;
    if (!cache.has(key)) cache.set(key, new THREE.SphereGeometry(1, o.n || 14, Math.round((o.n || 14) * 0.7)));
    return this.shape(name, cache.get(key), x, y, z, { ...o, s: [rx, ry, rz], uv: [2, 1] });
  }

  quad(name, x, y, z, w, h, o = {}) {
    if (!cache.has('q')) cache.set('q', new THREE.PlaneGeometry(1, 1));
    const m = METRES[name] || 1;
    return this.shape(name, cache.get('q'), x, y, z, { ...o, s: [w, h, 1], uv: o.uv || [w / m, h / m] });
  }

  // A cable or pipe through points.
  tube(name, points, r, o = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), !!o.closed);
    const g = new THREE.TubeGeometry(curve, o.steps || points.length * 5, r, o.n || 7, !!o.closed);
    return this.shape(name, g, 0, 0, 0, o);
  }

  geometry(name) {
    const a = this.parts.get(name);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(a.t, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 3));
    g.setIndex(a.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(a.i, 1) : new THREE.Uint16BufferAttribute(a.i, 1));
    g.computeBoundingSphere();
    return g;
  }

  // One mesh per material, all at once or one by one.
  meshes(o) { return [...this.pieces(o)]; }

  * pieces({ cast = true } = {}) {
    for (const name of this.parts.keys()) {
      const m = new THREE.Mesh(this.geometry(name), mat(name));
      const soft = FLAT.has(name);
      m.castShadow = cast && !soft;
      m.receiveShadow = name !== 'glow';
      if (name === 'shade' || name === 'mark') m.renderOrder = 1;
      yield m;
    }
  }
}
const cache = new Map();
const FLAT = new Set(['glow', 'shade', 'mark', 'ray', 'jelly', 'wet', 'rock', 'coral', 'weed', 'asphalt', 'pavers', 'dirt', 'tiles', 'floor', 'lane', 'court', 'pitch', 'snow', 'turf', 'crowd', 'strata']);

// The soft dark patch where a thing stands on the ground, and a row of equal parts.
export const shade = (k, x, d, w, l, y = 0.012) => k.quad('shade', x, y, -d, w, l, { rx: -Math.PI / 2, uv: [1, 1] });
export const each = (w, size, fn) => { const n = Math.max(1, Math.round(w / size)); for (let q = 0; q < n; q += 1) fn(-w / 2 + (q + 0.5) * (w / n), w / n, q); };

/* Trees: a trunk and a crown of leafy cards whose light behaves as if the crown were one round mass. */
export function tree(k, r, x, y, z, { h = 3.4, w = 1.9, tall = 1.5, cards = 46, tint = '#ffffff', kind = 0, trunk = '#8b7762', leaf = 'leaf' } = {}) {
  const lean = (r() - 0.5) * 0.3;
  k.tube('bark', [[x, y - 0.1, z], [x + lean * 0.4, y + h * 0.5, z], [x + lean, y + h + tall * 0.5, z]], 0.13 + h * 0.012, { c: trunk, n: 7, steps: 6 });
  for (let q = 0; q < 4; q += 1) { const a = q * 1.7 + r(); k.tube('bark', [[x + lean * 0.7, y + h * 0.75, z], [x + lean + Math.cos(a) * w * 0.35, y + h + tall * 0.2, z + Math.sin(a) * w * 0.35], [x + lean + Math.cos(a) * w * 0.7, y + h + tall * 0.6, z + Math.sin(a) * w * 0.7]], 0.05, { c: trunk, n: 5, steps: 5 }); }
  crown(k, r, x + lean, y + h + tall * 0.55, z, w, tall, cards, tint, kind, 1.25, leaf);
}

export function crown(k, r, cx, cy, cz, w, tall, cards, tint, kind, size = 1.25, leaf = 'leaf') {
  const a = k.part(leaf);
  const c = rgb(tint);
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const at = new THREE.Vector3();
  for (let q = 0; q < cards; q += 1) {
    const th = q * 2.39996;
    const f = 1 - (2 * (q + 0.5)) / cards;
    const rad = 0.62 + r() * 0.42;
    const s = Math.sqrt(1 - f * f);
    n.set(Math.cos(th) * s, f, Math.sin(th) * s);
    at.set(cx + n.x * w * rad, cy + n.y * tall * rad, cz + n.z * w * rad);
    u.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize();
    v.copy(n).cross(u).normalize();
    // Cards lie half along the surface, half through it, so the outline stays ragged.
    v.lerp(n, r() * 0.7).normalize();
    const z = size * (0.75 + r() * 0.5);
    const base = a.p.length / 3;
    const dark = 0.62 + 0.38 * Math.min(1, Math.max(0, (n.y + 0.7) / 1.4));
    for (const [i, j] of UV4) {
      a.p.push(at.x + (u.x * i + v.x * j) * z * 0.5, at.y + (u.y * i + v.y * j) * z * 0.5, at.z + (u.z * i + v.z * j) * z * 0.5);
      a.n.push(n.x, n.y + 0.25, n.z);
      a.t.push((kind + (i + 1) / 2) / 2, (j + 1) / 2);
      a.c.push(c[0] * dark, c[1] * dark, c[2] * dark);
    }
    a.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

export function palm(k, r, x, y, z, h = 7) {
  const lean = (r() - 0.5) * 1.6;
  k.tube('bark', [[x, y - 0.2, z], [x + lean * 0.2, y + h * 0.4, z], [x + lean, y + h, z]], 0.17, { c: '#a08a6c', n: 8, steps: 10 });
  const a = k.part('palm');
  const n = 13;
  for (let q = 0; q < n; q += 1) {
    const t = (q / n) * Math.PI * 2 + r() * 0.3;
    const L = 2.7 + r() * 0.7;
    const up = 0.75 - (q % 3) * 0.45;
    const dir = [Math.cos(t), Math.sin(t)];
    const base = a.p.length / 3;
    const steps = 5;
    for (let i = 0; i <= steps; i += 1) {
      const f = i / steps;
      const px = f * L * (1 - 0.18 * f);
      const py = up * f * 1.5 - f * f * 2.4;
      for (const s of [-1, 1]) {
        const hw = 0.72;
        a.p.push(x + lean + dir[0] * px - dir[1] * s * hw, y + h + py - Math.abs(s) * 0.22 * f, z + dir[1] * px + dir[0] * s * hw);
        a.n.push(dir[0] * 0.3, 0.95, dir[1] * 0.3);
        a.t.push(f * 0.96 + 0.02, (s + 1) / 2);
        const g = 0.6 + 0.4 * f;
        a.c.push(g, g, g);
      }
      if (i < steps) { const b = base + i * 2; a.i.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
  }
}

/* Lettering, in the site's own type. */
const FONT = 'NSH, "Noto Sans Hebrew", Arial, sans-serif';
export function letters(lines, { w = 512, h = 256, bg = '#ffc926', fg = '#151515', border = 0, edge = '#151515', sizes = [], radius = 0, stretch = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (bg) {
    if (border) { g.fillStyle = edge; g.beginPath(); g.roundRect(0, 0, w, h, radius); g.fill(); }
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(border, border, w - border * 2, h - border * 2, Math.max(0, radius - border)); g.fill();
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  const total = lines.reduce((n, _, i) => n + (sizes[i] ?? h * 0.5), 0);
  let y = h / 2 - total / 2;
  lines.forEach((t, i) => {
    let size = sizes[i] ?? h * 0.5;
    y += size / 2;
    const slot = size;
    g.font = `900 ${size}px ${FONT}`;
    if (stretch && 'fontStretch' in g) g.fontStretch = 'extra-condensed';
    while (g.measureText(t).width > w - border * 2 - 30 && size > 10) { size -= 2; g.font = `900 ${size}px ${FONT}`; }
    g.fillText(t, w / 2, y + size * 0.04);
    y += slot / 2;
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
export const plane = new THREE.PlaneGeometry(1, 1);
