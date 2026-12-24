// A closed circuit through the city: the line it follows, what lies on it and what stands beside it.
import { THREE, Kit, clamp, letters, mat, plane, rng } from './stage.js';
import { shade, tree, palm } from '../game/kit.js';
import { ground } from '../game/mats.js';

export const HALF = 7.4; // from the middle to the edge of the asphalt
export const WALL = HALF + 0.95; // where the barrier starts
const STEP = 2;

// The circuits, as points on a map in metres: across, along, height.
const MAPS = {
  ring: [[0, 0, 0], [0, -190, 0], [30, -330, 3], [150, -400, 7], [290, -350, 7], [330, -220, 4], [270, -110, 1], [300, 20, 0], [390, 130, 0], [360, 270, 3], [220, 320, 6], [90, 250, 5], [10, 140, 1]],
  coast: [[0, 0, 0], [-20, -220, 2], [40, -430, 6], [30, -620, 3], [120, -760, 0], [270, -740, 0], [310, -600, 3], [250, -470, 7], [310, -330, 8], [420, -230, 4], [400, -80, 0], [270, -40, 0], [230, 90, 2], [110, 190, 4], [20, 130, 2]],
  towers: [[0, 0, 0], [0, -170, 0], [60, -250, 2], [170, -240, 5], [220, -330, 7], [170, -430, 7], [230, -520, 4], [360, -510, 1], [420, -400, 0], [360, -290, 0], [390, -180, 3], [500, -120, 6], [500, 0, 5], [400, 50, 2], [290, -20, 0], [200, 60, 0], [110, 170, 2], [20, 120, 1]],
  final: [[0, 0, 0], [0, -260, 2], [70, -390, 6], [10, -510, 8], [60, -650, 6], [210, -690, 2], [330, -620, 0], [310, -480, 0], [410, -400, 3], [540, -430, 6], [620, -330, 7], [560, -200, 4], [430, -190, 0], [380, -70, 0], [480, 40, 2], [430, 170, 5], [290, 180, 5], [230, 70, 2], [150, 110, 0], [90, 220, 0], [15, 160, 0]],
};

export class Road {
  constructor(name, { back = false, flat = false } = {}) {
    let p = MAPS[name].map(([x, z, y]) => new THREE.Vector3(x, flat ? 0 : y, z));
    if (back) p = [p[0], ...p.slice(1).reverse()];
    const c = new THREE.CatmullRomCurve3(p, true, 'centripetal');
    c.arcLengthDivisions = 3000;
    this.L = c.getLength();
    const n = Math.round(this.L / STEP);
    this.n = n;
    this.step = this.L / n;
    const pts = c.getSpacedPoints(n);
    this.x = pts.map((q) => q.x);
    this.z = pts.map((q) => q.z);
    this.y = pts.map((q) => q.y);
    // Heading 0 looks towards -z; it grows to the right.
    this.h = [];
    let last = 0;
    for (let i = 0; i <= n; i += 1) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      let h = Math.atan2(this.x[b] - this.x[a], -(this.z[b] - this.z[a]));
      while (h - last > Math.PI) h -= Math.PI * 2;
      while (h - last < -Math.PI) h += Math.PI * 2;
      this.h.push(h);
      last = h;
    }
    const turn = this.h[n] - this.h[0];
    const raw = Array.from({ length: n }, (_, i) => { const a = i ? this.h[i - 1] : this.h[n - 1] - turn; return (this.h[i + 1] - a) / (2 * this.step); });
    this.k = raw.map((_, i) => { let s = 0; for (let q = -4; q <= 4; q += 1) s += raw[(i + q + n) % n]; return s / 9; });
    this.turn = turn;
  }

  // Everything about one spot on the line.
  at(s, out = {}) {
    const f = (((s % this.L) + this.L) % this.L) / this.step;
    const i = Math.floor(f) % this.n;
    const t = f - Math.floor(f);
    const j = i + 1;
    const lap = Math.floor(s / this.L);
    out.x = this.x[i] + (this.x[j] - this.x[i]) * t;
    out.y = this.y[i] + (this.y[j] - this.y[i]) * t;
    out.z = this.z[i] + (this.z[j] - this.z[i]) * t;
    out.h = this.h[i] + (this.h[j] - this.h[i]) * t + lap * this.turn;
    out.k = this.k[i];
    out.up = (this.y[j] - this.y[i]) / this.step;
    return out;
  }

  place(s, x, out = {}) { this.at(s, out); out.x += Math.cos(out.h) * x; out.z += Math.sin(out.h) * x; return out; }

  // The sharpest bend between here and `far` metres ahead.
  sharp(s, far) { let m = 0; const i = Math.floor((((s % this.L) + this.L) % this.L) / this.step); for (let q = 0; q < far / this.step; q += 2) { const k = this.k[(i + q) % this.n]; if (Math.abs(k) > Math.abs(m)) m = k; } return m; }

  // A long strip that follows the road. rows: [across, above, u]; skirt rows may go down to the ground.
  strip(kit, name, a, b, rows, { c = '#ffffff', v = 4.5, flip = false, low } = {}) {
    const p = kit.part(name);
    const base = p.p.length / 3;
    const col = new THREE.Color(c);
    const w = rows.length;
    const o = {};
    for (let i = a; i <= b; i += 1) {
      this.at(i * this.step, o);
      const cx = Math.cos(o.h);
      const cz = Math.sin(o.h);
      rows.forEach(([x, y, u], r) => {
        const near = rows[Math.max(0, r - 1)];
        const far = rows[Math.min(w - 1, r + 1)];
        let nx = -(far[1] - near[1]);
        let ny = far[0] - near[0];
        const l = Math.hypot(nx, ny) || 1;
        nx /= l; ny /= l;
        if (flip) { nx = -nx; ny = -ny; }
        p.p.push(o.x + cx * x, low !== undefined && r === low ? -0.3 : o.y + y, o.z + cz * x);
        p.n.push(cx * nx, ny, cz * nx);
        p.t.push(u, (i * this.step) / v);
        p.c.push(col.r, col.g, col.b);
      });
    }
    for (let i = 0; i < b - a; i += 1) for (let r = 0; r < w - 1; r += 1) {
      const q = base + i * w + r;
      if (flip) p.i.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); else p.i.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
    }
  }

  // How far a point is from the nearest part of the road.
  far(x, z) { let m = 1e9; for (let i = 0; i < this.n; i += 3) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); }
}

const PLACES = [['השלום', 'מגדלים'], ['ההלכה', 'רוקח'], ['ארלוזורוב', 'מרכז'], ['חולון', 'ירושלים'], ['קיבוץ גלויות', 'יפו'], ['לה גרדיה', 'ההגנה']];

// Builds everything a circuit needs, in pieces that can be skipped when out of sight.
// o: { wet, sea, rich: 0..2, lamp, seed }
export function* build(road, o) {
  const r = rng(o.seed || 5);
  const { n, step } = road;
  const size = 48;
  const lots = homes(road, r, o);
  const flat = !!o.wet;
  const p = {};
  for (let a = 0; a < n; a += size) {
    const b = Math.min(n, a + size);
    const k = new Kit();
    const far = new Kit();
    const s0 = a * step;
    const s1 = b * step;
    road.strip(k, o.wet ? 'wet' : 'asphalt', a, b, [[-HALF - 1, 0, 0], [-HALF * 0.5, 0.05, 1], [0, 0.07, 1.9], [HALF * 0.5, 0.05, 2.8], [HALF + 1, 0, 3.8]], { c: o.wet ? '#8e939c' : '#b9b7b4' });
    for (const s of [-1, 1]) {
      road.strip(k, 'mark', a, b, s < 0 ? [[-HALF + 0.05, 0.03, 0], [-HALF + 0.27, 0.035, 0.2]] : [[HALF - 0.27, 0.035, 0], [HALF - 0.05, 0.03, 0.2]], { c: '#f4f0e4', v: 1.4 });
      // The concrete barrier and the wall of the embankment
      const w = [[WALL, 0, 0], [WALL + 0.07, 0.3, 0.09], [WALL + 0.2, 0.92, 0.26], [WALL + 0.44, 0.92, 0.33], [WALL + 0.6, 0, 0.6]].map(([x, y, u]) => [x * s, y, u]);
      road.strip(k, 'concrete', a, b, w, { c: '#cfccc4', v: 4, flip: s > 0 });
      if (!flat) road.strip(k, 'concrete', a, b, [[(WALL + 0.6) * s, 0.02, 0], [(WALL + 0.62) * s, -9, 2]], { c: '#8f8c86', v: 4, flip: s > 0, low: 1 });
      road.strip(k, 'metal', a, b, [[(WALL + 0.29) * s, 1.36, 0], [(WALL + 0.35) * s, 1.36, 0.1], [(WALL + 0.35) * s, 1.44, 0.2], [(WALL + 0.29) * s, 1.44, 0.3]], { c: '#8b9096', v: 2.2 });
    }
    // Broken lines between the lanes
    for (let s = Math.ceil(s0 / 9) * 9; s < s1; s += 9) for (const x of [-HALF / 3, HALF / 3]) { road.place(s, x, p); k.quad('mark', p.x, p.y + 0.085, p.z, 0.16, 3.4, { rx: -Math.PI / 2, ry: -p.h, c: '#f4f0e4' }); }
    for (let s = Math.ceil(s0 / 3) * 3; s < s1; s += 3) for (const e of [-1, 1]) { road.place(s, (WALL + 0.32) * e, p); k.box('metal', p.x, p.y + 1.16, p.z, 0.05, 0.5, 0.05, { c: '#7d8288', b: 0, ry: -p.h }); }
    // Arrows on the outside of a sharp bend
    for (let s = Math.ceil(s0 / 8) * 8; s < s1; s += 8) {
      const bend = road.sharp(s, 6);
      if (Math.abs(bend) > 0.012) { const e = bend > 0 ? -1 : 1; road.place(s, (WALL + 0.35) * e, p); k.box('glow', p.x, p.y + 1.75, p.z, 1.3, 0.62, 0.05, { ry: -p.h, c: '#ffb400', glow: 1.15, b: 0.02 }); for (const q of [-0.32, 0.12]) for (const v of [-1, 1]) k.box('paint', p.x + Math.cos(p.h) * (q + 0.1) + Math.sin(-p.h) * -0.04, p.y + 1.75 + v * 0.13, p.z + Math.sin(p.h) * (q + 0.1) + Math.cos(p.h) * 0.04, 0.4, 0.1, 0.03, { ry: -p.h, rz: v * -e * -0.75, c: '#121212', b: 0 }); }
    }
    // Street lamps with a pool of light under each
    for (let s = Math.ceil(s0 / 34) * 34; s < Math.min(s1, road.L - 12); s += 34) {
      const e = Math.round(s / 34) % 2 ? 1 : -1;
      road.place(s, (WALL + 0.9) * e, p);
      const cx = Math.cos(p.h);
      const cz = Math.sin(p.h);
      k.cyl('metal', p.x, p.y + 4.3, p.z, 0.1, 9.4, { top: 0.06, n: 8, c: '#787d84' });
      k.box('metal', p.x - cx * e * 1.5, p.y + 9, p.z - cz * e * 1.5, 3.2, 0.1, 0.1, { ry: -p.h, c: '#787d84', b: 0 });
      k.box('gloss', p.x - cx * e * 3, p.y + 9, p.z - cz * e * 3, 1.1, 0.12, 0.36, { ry: -p.h, c: '#3b3f45', b: 0.03 });
      if (o.lamp) {
        k.box('glow', p.x - cx * e * 3, p.y + 8.92, p.z - cz * e * 3, 0.9, 0.05, 0.26, { ry: -p.h, c: o.lamp, glow: 14, b: 0 });
        far.quad('jelly', p.x - cx * e * 3.4, p.y + 0.11, p.z - cz * e * 3.4, 21, 21, { rx: -Math.PI / 2, uv: [1, 1], c: o.lamp, glow: o.wet ? 0.36 : 0.5 });
      }
    }
    // Signs over the road
    for (let s = Math.ceil(s0 / 420) * 420; s < s1; s += 420) if (s > 60) {
      road.at(s, p);
      const ry = -p.h;
      const cx = Math.cos(p.h);
      const cz = Math.sin(p.h);
      for (const e of [-1, 1]) k.box('metal', p.x + cx * e * 9.6, p.y + 3.3, p.z + cz * e * 9.6, 0.3, 7.2, 0.3, { c: '#8d9298', ry, b: 0.02 });
      for (const y of [6.3, 7]) k.box('metal', p.x, p.y + y, p.z, 19.6, 0.16, 0.16, { c: '#8d9298', ry, b: 0 });
      const q = PLACES[Math.round(s / 420) % PLACES.length];
      for (const [i, x] of [[0, 4.2], [1, -4.2]]) k.say({ lines: [q[i], i ? '⬇  1 ק״מ' : '⬇'], x: p.x + cx * x + Math.sin(p.h) * -0.2, y: p.y + 6.7, z: p.z + cz * x + Math.cos(p.h) * 0.2, w: 6.2, h: 2.5, ry, bg: i ? '#0b5d3b' : '#0c4a9a', o: { sizes: [104, 66], border: 8, edge: '#eef0ea', radius: 16, fg: '#f6f6f0', w: 520, h: 210 } });
    }
    // The line where a lap begins
    if (a === 0) {
      for (let i = 0; i < 20; i += 1) for (let j = 0; j < 3; j += 1) { road.place(2 + j * 0.8, -HALF + (i + 0.5) * ((HALF * 2) / 20), p); k.quad('mark', p.x, p.y + 0.09, p.z, (HALF * 2) / 20, 0.8, { rx: -Math.PI / 2, ry: -p.h, c: (i + j) % 2 ? '#fbfaf5' : '#101010' }); }
      road.at(2.8, p);
      const cx = Math.cos(p.h);
      const cz = Math.sin(p.h);
      for (const e of [-1, 1]) { for (const d of [-0.5, 0.5]) k.box('metal', p.x + cx * e * 9.9 - Math.sin(p.h) * d, p.y + 4, p.z + cz * e * 9.9 + Math.cos(p.h) * d, 0.18, 8.6, 0.18, { c: '#22252a', ry: -p.h, b: 0 }); for (let y = 0.8; y < 8; y += 1.2) k.box('metal', p.x + cx * e * 9.9, p.y + y, p.z + cz * e * 9.9, 0.1, 0.1, 1.2, { c: '#22252a', ry: -p.h, rx: y % 2.4 > 1.2 ? 0.8 : -0.8, b: 0 }); }
      k.box('paint', p.x, p.y + 8, p.z, 20.4, 1.9, 0.5, { c: '#17181b', ry: -p.h });
      k.box('glow', p.x, p.y + 6.98, p.z, 20.4, 0.08, 0.52, { c: '#ffc926', glow: 5, ry: -p.h, b: 0 });
      for (const f of [0.27, -0.27]) k.say({ lines: ['מירוץ החיים · איילון'], x: p.x - Math.sin(p.h) * f, y: p.y + 8, z: p.z + Math.cos(p.h) * f, w: 15, h: 1.7, ry: -p.h + (f < 0 ? Math.PI : 0), bg: '#ffc926', o: { w: 1240, h: 140, sizes: [112] } });
    }
    for (const t of lots) if (t.i >= a && t.i < b) home(k, far, t, r, o);
    yield [k, far];
  }
  // What lies between the roads
  const kit = new Kit();
  const [x0, x1, z0, z1] = [Math.min(...road.x) - 420, Math.max(...road.x) + 420, Math.min(...road.z) - 420, Math.max(...road.z) + 420];
  if (!o.sea) kit.quad(o.wet ? 'concrete' : 'dirt', (x0 + x1) / 2, -0.32, (z0 + z1) / 2, x1 - x0, z1 - z0, { rx: -Math.PI / 2, c: o.soil || '#6b675f' });
  else { const cut = Math.min(...road.x) - 16; kit.quad('sand', (cut + x1) / 2, -0.32, (z0 + z1) / 2, x1 - cut, z1 - z0, { rx: -Math.PI / 2, c: '#c9b695' }); }
  yield [kit, null];
}

export function sea(road) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2400), ground('water'));
  const cut = Math.min(...road.x) - 14;
  const uv = m.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 90, uv.getY(i) * 150);
  m.rotation.x = -Math.PI / 2;
  m.position.set(cut - 700, -0.28, (Math.min(...road.z) + Math.max(...road.z)) / 2);
  return m;
}

// Where houses may stand: beside the road, never on another part of it and never inside each other.
function homes(road, r, o) {
  const out = [];
  const p = {};
  const gap = [40, 27, 21][o.rich ?? 2];
  const west = Math.min(...road.x);
  for (let i = 0; i < road.n; i += Math.round(gap / road.step)) for (const e of [-1, 1]) for (const row of [0, 1]) {
    if (row && (r() < 0.35 || (o.rich ?? 2) === 0)) continue;
    const kind = o.sea && r() < 0.35 ? 'palms' : r() < (o.high ?? 0.4) + row * 0.3 ? 'tower' : r() < 0.5 ? 'shikun' : r() < 0.62 ? 'stone' : r() < 0.5 ? 'trees' : 'board';
    const w = kind === 'tower' ? 15 + r() * 11 : 15 + r() * 9;
    const d = kind === 'tower' ? 15 + r() * 9 : 11 + r() * 5;
    const h = kind === 'tower' ? 34 + r() * (70 + row * 60) : 10 + Math.floor(r() * 5) * 3;
    const reach = kind === 'board' || kind === 'palms' || kind === 'trees' ? 7 : Math.hypot(w, d) / 2;
    const off = WALL + 4 + reach + r() * 9 + row * (34 + r() * 30);
    road.place(i * road.step, off * e, p);
    if (o.sea && p.x < west + 12) continue;
    if (road.far(p.x, p.z) < WALL + 2.5 + reach) continue;
    if (out.some((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (q.reach + reach + 1.5) ** 2)) continue;
    out.push({ i, x: p.x, z: p.z, h, w, d, kind, reach, e, ry: -p.h + (r() < 0.8 ? 0 : 0.5), turn: p.h, y: p.y });
  }
  return out;
}

const PAINTS = ['#e9e2d2', '#d9d2c4', '#efe6d4', '#cfd3d6', '#e2d3bd', '#c9c4bb'];
function home(k, far, t, r, o) {
  const { x, z, w, d, h, ry } = t;
  if (t.kind === 'palms') { for (let q = 0; q < 2; q += 1) palm(k, r, x + (r() - 0.5) * 9, -0.3, z + (r() - 0.5) * 9, 7 + r() * 4); return; }
  if (t.kind === 'trees') { for (let q = 0; q < 2; q += 1) tree(k, r, x + (r() - 0.5) * 9, -0.3, z + (r() - 0.5) * 9, { h: 3.6, w: 2.4, tall: 2, cards: 26, tint: '#8fa07a' }); return; }
  if (t.kind === 'board') {
    // An advertisement that looks at the drivers
    const y = t.y + 9;
    k.cyl('metal', x, y / 2 - 1, z, 0.35, y, { n: 10, c: '#5c6167' });
    const face = -t.turn - t.e * 0.5;
    k.box('metal', x, y + 1.2, z, 11.6, 5.6, 0.5, { ry: face, c: '#2b2e33' });
    const [lines, bg, fg] = [[['AI', 'עובד בשבילכם'], '#101113', '#ffc926'], [['ניטרו', 'רק למי שמחליק'], '#d8232a', '#ffffff'], [['אמיר שאול', 'מערכות ו־IT'], '#ffc926', '#141414'], [['לילה טוב', 'תל אביב'], '#0c2f6b', '#ffffff'], [['גיבוי?', 'עכשיו.'], '#0d7a4c', '#ffffff']][Math.floor(r() * 5)];
    k.say({ lines, x: x + Math.sin(face) * 0.27, y: y + 1.2, z: z + Math.cos(face) * 0.27, w: 11, h: 5.1, ry: face, bg, lit: o.lamp ? 1.25 : 1, o: { w: 1024, h: 474, sizes: [230, 120], fg } });
    return;
  }
  const c = t.kind === 'tower' ? ['#c9d2da', '#aeb8c2', '#d8d4cb', '#98a4b0'][Math.floor(r() * 4)] : PAINTS[Math.floor(r() * PAINTS.length)];
  k.box(t.kind, x, h / 2 - 0.3, z, w, h, d, { ry, c, b: 0.06, grime: 0.35, u: Math.floor(r() * 9) * 3 });
  if (t.kind === 'tower') {
    k.box('concrete', x, h + 0.6, z, w * 0.6, 2.4, d * 0.6, { ry, c: '#8c8f93' });
    if (h > 70 && o.lamp) { k.cyl('metal', x, h + 5, z, 0.14, 8, { n: 6, c: '#8a8f95' }); k.ball('glow', x, h + 9, z, 0.35, 0.35, 0.35, { c: '#ff2a1a', glow: 9, n: 8 }); if (r() < 0.6) k.box('glow', x, h - 0.5, z, w + 0.2, 0.3, d + 0.2, { ry, c: ['#ffc926', '#3fd0ff', '#ffffff', '#ff5a8a'][Math.floor(r() * 4)], glow: 3.4, b: 0 }); }
  } else {
    k.box('concrete', x, h, z, w + 0.4, 0.9, d + 0.4, { ry, c: '#bdb7aa' });
    for (let q = 0; q < 3; q += 1) { const a = (r() - 0.5) * w * 0.7; const px = x + Math.cos(-ry) * a; const pz = z + Math.sin(-ry) * a; k.cyl('paint', px, h + 1.4, pz, 0.42, 1.3, { c: '#eceae4', n: 12 }); k.quad('gloss', px, h + 1, pz + 1, 1.6, 1.5, { rx: -0.8, c: '#16222e' }); }
  }
  shade(k, x, -z, w + 5, d + 5, -0.29);
}

export const board = (k, group) => {
  for (const q of k.words || []) {
    const map = letters(q.lines, { bg: q.bg, ...q.o });
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, transparent: !!q.o?.radius }));
    m.material.color.setScalar(q.lit ?? 0.9);
    m.scale.set(q.w, q.h, 1);
    m.position.set(q.x, q.y, q.z);
    m.rotation.y = q.ry;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
  }
};
export { clamp, mat };
