// The road as plain data: segments, 90-degree corners, obstacle rows, coins.
// No graphics here, so the rules can be tested on their own.
import { CHAPTERS } from './story.js';

export const LANE = 2.3;
export const HALF = 3.6; // half of the road's width
export const GAP = 4;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// '.' free, 'L' jump over, 'H' slide under, 'B' go around, 'G' hole across the road
const ROWS = [
  { p: 'B..', w: () => 3 }, { p: '.B.', w: () => 3 }, { p: '..B', w: () => 3 },
  { p: 'LLL', w: () => 2.4 }, { p: 'HHH', w: () => 2.4 },
  { p: 'GGG', w: (k) => (k > 0.2 ? 2 : 0) },
  { p: 'BB.', w: (k) => 0.6 + k * 1.6 }, { p: '.BB', w: (k) => 0.6 + k * 1.6 }, { p: 'B.B', w: (k) => 0.6 + k * 1.6 },
  { p: 'BL.', w: (k) => k * 1.5 }, { p: '.HB', w: (k) => k * 1.5 }, { p: 'LB.', w: (k) => k * 1.5 },
  { p: 'BLB', w: (k) => (k > 0.4 ? 1.5 : 0) }, { p: 'BHB', w: (k) => (k > 0.4 ? 1.5 : 0) },
  { p: 'HBL', w: (k) => (k > 0.6 ? 1.5 : 0) }, { p: 'LBH', w: (k) => (k > 0.6 ? 1.5 : 0) },
];

export const HELP = ['shield', 'magnet', 'double'];

export class Track {
  // piece, start: where on the road of a chapter to begin, after getting up from a fall
  constructor({ seed = 1, from = 0, piece = 0, start = 2, endless = false, tutorial = false } = {}) {
    this.r = rng(seed);
    this.endless = endless;
    this.tutorial = tutorial;
    this.chapter = from;
    this.piece = piece;
    this.start = start;
    this.lap = 0;
    this.heading = 0; // quarter turns, +1 is left
    this.x = 0;
    this.z = 0;
    this.lane = 0; // the lane the coins lead through
    this.id = 0;
    this.lastRow = '';
    this.done = false;
  }

  speedOf(ci) {
    const c = CHAPTERS[ci];
    return this.endless ? Math.min(29, 19 + this.lap * 2.5 + ci * 0.8) : c.speed;
  }

  next() {
    if (this.done) return null;
    const ci = this.chapter;
    const c = CHAPTERS[ci];
    const portal = this.piece >= c.lengths.length;
    const last = portal && ci === CHAPTERS.length - 1 && !this.endless;
    const len = portal ? c.door : c.lengths[this.piece];
    const seg = {
      id: this.id, ci, piece: this.piece, len, heading: this.heading, ox: this.x, oz: this.z,
      gate: this.piece === 0, portal, last, turn: 0, obstacles: [], gaps: [], coins: [], items: [], path: [],
      speed: this.speedOf(ci),
    };
    this.id += 1;

    // A straight run to a door. Behind it another world begins, far away from this one.
    if (portal) {
      this.done = last;
      for (let d = 12; d < len - 18; d += 1.7) for (const l of [-1, 0, 1]) seg.coins.push({ d, x: l * LANE, y: 0.9 });
      this.lane = 0;
      this.x += 1200;
      this.step();
      return seg;
    }

    if (this.id === 1) seg.first = true;
    // -1 left, +1 right. The road never doubles back on itself.
    seg.turn = this.heading === 0 ? (this.r() < 0.5 ? -1 : 1) : Math.sign(this.heading);
    this.fill(seg, c);

    const a = (this.heading * Math.PI) / 2;
    this.x += -Math.sin(a) * len;
    this.z += -Math.cos(a) * len;
    this.heading -= seg.turn;

    this.step();
    return seg;
  }

  step() {
    const c = CHAPTERS[this.chapter];
    this.piece += 1;
    if (this.piece < c.lengths.length + (c.door ? 1 : 0)) return;
    this.piece = 0;
    this.chapter += 1;
    if (this.endless && this.chapter >= CHAPTERS.length) { this.chapter = 0; this.lap += 1; }
  }

  pick(k, solid) {
    const list = ROWS.filter((o) => o.p !== this.lastRow && !(solid && o.p === 'GGG'));
    const total = list.reduce((n, o) => n + o.w(k), 0);
    let v = this.r() * total;
    for (const o of list) { v -= o.w(k); if (v <= 0) { this.lastRow = o.p; return o.p; } }
    return 'B..';
  }

  fill(seg, c) {
    const k = this.endless ? Math.min(1, 0.6 + this.lap * 0.2) : c.hard;
    const step = Math.max(15, seg.speed * (1.28 - k * 0.2) * (c.phys?.room || 1));
    const rows = [];
    if (this.tutorial && seg.id === 0) {
      rows.push([42, 'LLL', 'jump'], [64, 'HHH', 'slide'], [86, '.BB', 'side']);
    } else {
      let d = seg.gate ? 30 : 19;
      // A few quiet seconds to find one's feet, however fast this world is.
      if (seg.first) d = this.start + (this.start > 2 ? 34 : Math.max(44, seg.speed * 3.6));
      for (; d < seg.len - 17; d += step * (0.92 + this.r() * 0.3)) rows.push([d, this.pick(k, c.solid || (seg.first && !rows.length))]);
    }

    let from = seg.first ? this.start + 12 : seg.gate ? 16 : 9;
    const wise = [].concat(c.ai).includes(seg.piece);
    let lane = this.lane;
    rows.forEach(([d, p, teach], i) => {
      const at = lane;
      // Safest lane through this row, nearest to where the coins already are.
      const cost = (l) => ({ '.': 0, L: 1.2, H: 1.2, G: 1, B: 99 }[p[l + 1]] + Math.abs(l - lane) * 0.8);
      lane = [-1, 0, 1].sort((a, b) => cost(a) - cost(b))[0];
      const act = p[lane + 1];
      seg.path.push({ d, lane, act, teach });

      if (p === 'GGG') seg.gaps.push({ d, d0: d - GAP / 2, d1: d + GAP / 2 });
      else if (p === 'LLL' || p === 'HHH') seg.obstacles.push({ type: p[0], wide: true, lanes: [-1, 0, 1], x: 0, d });
      else [...p].forEach((t, n) => { if (t !== '.') seg.obstacles.push({ type: t, wide: false, lanes: [n - 1], x: (n - 1) * LANE, d }); });

      // Coins: slide over to the safe lane, then up and over when it is a jump.
      if (this.r() < 0.78 || teach) {
        const a = from + 2;
        const b = d - (act === '.' ? -3 : 4.5);
        for (let q = a; q < b; q += 1.9) {
          const t = Math.min(1, Math.max(0, (q - a) / Math.max(1, (b - a) * 0.55)));
          seg.coins.push({ d: q, x: (at + (lane - at) * t) * LANE, y: 0.9 });
        }
        if (act === 'L' || act === 'G') {
          for (let n = -2; n <= 2; n += 1) seg.coins.push({ d: d + n * 1.5, x: lane * LANE, y: 2.35 - n * n * 0.22 });
        } else if (act === 'H') {
          for (let n = -1; n <= 1; n += 1) seg.coins.push({ d: d + n * 1.7, x: lane * LANE, y: 0.55 });
        }
      }
      from = d + 4;

      // One skill per road piece, halfway to the next row, on the safe line.
      if (i === Math.min(1, rows.length - 1)) {
        const text = this.endless ? null : c.skills[seg.piece];
        const mid = d + 3.2;
        if (text) seg.items.push({ kind: 'skill', text, d: mid, x: lane * LANE, y: 1.35 });
        else if (wise) seg.items.push({ kind: 'ai', d: mid, x: lane * LANE, y: 1.35 });
      }
      if (i === 0 && wise && (this.endless ? this.r() < 0.7 : c.skills[seg.piece])) {
        seg.items.push({ kind: 'ai', d: d + step * 0.6, x: lane * LANE, y: 1.35 });
      }
      // Now and then a helping hand: a shield, a magnet, or double coins.
      if (i === 2 && this.r() < 0.55) seg.items.push({ kind: HELP[Math.floor(this.r() * HELP.length)], d: d + 4.2, x: lane * LANE, y: 1.35 });
    });
    // Nothing in the way on what is left of this piece: its skill still waits there.
    if (!rows.length && !this.endless && c.skills[seg.piece]) seg.items.push({ kind: 'skill', text: c.skills[seg.piece], d: Math.min(seg.len - 6, this.start + 14), x: 0, y: 1.35 });
    this.lane = lane;
  }
}
