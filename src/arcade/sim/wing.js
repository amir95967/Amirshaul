// A canyon as a formula, and how a wingsuit falls through it.
const G = 9.81;
const LEAP = 1.35;
export const STAGES = [
  { long: 3300, half: 27, lean: 0.34, wind: [26, 210], rim: 95, rings: 7.6, arches: 0, posts: 0, seed: 3 },
  { long: 3500, half: 24, lean: 0.26, wind: [28, 190], rim: 95, rings: 7.2, arches: 7, posts: 0, seed: 8 },
  { long: 3700, half: 18, lean: 0.17, wind: [34, 180], rim: 100, rings: 6.6, arches: 2, posts: 4, seed: 14 },
  { long: 3500, half: 21, lean: 0.24, wind: [32, 190], rim: 95, rings: 7, arches: 3, posts: 5, seed: 21, fog: true },
  { long: 3900, half: 12.5, lean: 0.075, wind: [34, 170], rim: 120, rings: 5.8, arches: 2, posts: 0, seed: 33 },
  { long: 4300, half: 15, lean: 0.13, wind: [40, 170], rim: 110, rings: 6, arches: 5, posts: 7, seed: 47, night: true },
];
const dice = (seed) => { let a = (Math.floor(seed) * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Canyon {
  constructor(n) {
    const o = STAGES[n];
    Object.assign(this, { o, n, long: o.long });
    const r = dice(o.seed);
    this.p = Array.from({ length: 10 }, () => r() * 6.28);
    // The floor falls about as steeply as one glides.
    this.floor = [];
    let y = 0;
    for (let s = -120; s <= o.long + 700; s += 2) { this.floor.push(y); y -= 2 * 0.37 * (1 + 0.22 * Math.sin(s / 173 + this.p[0]) + 0.12 * Math.sin(s / 61 + this.p[1])) * (1 - 0.75 * soft(o.long + 40, o.long + 330, s)); }
    this.arches = [];
    this.posts = [];
    const spread = (many, from, to) => Array.from({ length: many }, (_, i) => from + ((i + 0.25 + r() * 0.5) * (to - from)) / many);
    for (const s of spread(o.arches, 380, o.long - 160)) this.arches.push({ s, high: 30 + r() * 9, r: 6.5 + r() * 2.5 });
    for (const s of spread(o.posts, 300, o.long - 200)) if (!this.arches.some((a) => Math.abs(a.s - s) < 90)) { const e = r() < 0.5 ? -1 : 1; this.posts.push({ s, x: this.mid(s) + e * o.half * (0.1 + r() * 0.35), r: Math.min(5.4, o.half * 0.24) + r() * 1.6, h: 58 + r() * 26 }); }
    // Rings: from side to side, near the rock but never in it, always reachable from the one before.
    this.rings = [];
    let e = r() < 0.5 ? -1 : 1;
    let h = 44;
    for (let s = 210; s < o.long - 50; s += 92 + r() * 26) {
      const a = this.arches.find((q) => Math.abs(q.s - s) < 60);
      const p = this.posts.find((q) => Math.abs(q.s - s) < 62);
      let at = s;
      h = Math.min(62, Math.max(17, h + (r() - 0.5) * 24));
      if (a) { at = a.s; h = a.high * 0.5; } else if (p) { at = p.s; h = Math.min(h, p.h - 14); }
      const w = this.wall(at, 1, h) - this.mid(at);
      const v = this.mid(at) - this.wall(at, -1, h);
      const room = Math.min(w, v) - o.rings - 1.6;
      const aside = (0.25 + r() * 0.6) * (this.rings.length ? [0.6, 0.8, 1, 1, 1, 1][n] : 0);
      let x = this.mid(at) + (w - v) / 2 + e * Math.max(0, room) * aside;
      if (a) x = this.mid(at) + e * Math.max(0, room) * 0.25;
      if (p) { const free = p.x > this.mid(at) ? -1 : 1; x = (p.x + free * p.r + this.wall(at, free, h)) / 2; }
      if (this.rings.length && at - this.rings.at(-1).s < 60) { s = at; continue; }
      this.rings.push({ s: at, x, h, r: o.rings });
      s = at;
      e = r() < 0.75 ? -e : e;
    }
    // No ring asks for a steeper dive or climb than there is room for.
    const { rings } = this;
    const fixed = (q) => this.arches.some((a) => a.s === q.s);
    for (let i = rings.length - 2; i >= 0; i -= 1) if (!fixed(rings[i])) rings[i].h = Math.min(rings[i].h, rings[i + 1].h + (rings[i + 1].s - rings[i].s) * 0.17);
    for (let i = 1; i < rings.length; i += 1) if (!fixed(rings[i])) rings[i].h = Math.min(rings[i].h, rings[i - 1].h + (rings[i].s - rings[i - 1].s) * 0.13);
    for (const q of rings) { const w = this.wall(q.s, 1, q.h) - q.r - 1.2; const v = this.wall(q.s, -1, q.h) + q.r + 1.2; if (v < w) q.x = Math.min(w, Math.max(v, q.x)); else q.x = (v + w) / 2; }
  }

  mid(s) { const [a, l] = this.o.wind; const k = soft(0, 260, s); return k * (a * Math.sin(s / l + this.p[2]) + a * 0.36 * Math.sin(s / (l * 0.43) + this.p[3])) + (1 - k) * a * Math.sin(this.p[2]) * 0; }

  bottom(s) { const q = Math.min(this.floor.length - 2, Math.max(0, (s + 120) / 2)); const i = Math.floor(q); return this.floor[i] + (this.floor[i + 1] - this.floor[i]) * (q - i); }

  // Where the rock begins on one side (−1 left, 1 right), h metres above the floor
  wall(s, e, h) {
    const { o, p } = this;
    const open = soft(o.long + 20, o.long + 330, s) * 120 + soft(120, -100, s) * 26;
    const w = o.half * (1 + 0.24 * Math.sin(s / 83 + p[4] + e * 1.7)) + h * o.lean * (1 + 0.35 * Math.sin(s / 131 + p[5] + e));
    const step = 1.5 * (Math.sin(h / 5.2 + 0.5 * Math.sin(s / 47 + e)) * 0.5 + h / 26);
    const rough = 1.5 * Math.sin(s / 13.7 + h / 11 + p[6] * e) * Math.sin(h / 8.3 + s / 37) + 0.8 * Math.sin(s / 5.3 + h / 4.1 + p[7]);
    return this.mid(s) + e * Math.max(6, w + step + rough * Math.min(1, h / 8) + open);
  }

  // How much air there is around a point: below, to the sides, and to whatever stands in the way.
  air(s, x, y) {
    const h = y - this.bottom(s);
    let d = h;
    d = Math.min(d, x - this.wall(s, -1, Math.max(0, h)), this.wall(s, 1, Math.max(0, h)) - x);
    for (const q of this.posts) if (Math.abs(q.s - s) < 30 && h < q.h) d = Math.min(d, Math.hypot(q.s - s, q.x - x) - q.r * (1 - 0.25 * (h / q.h)));
    for (const a of this.arches) if (Math.abs(a.s - s) < 30) d = Math.min(d, this.toArch(a, s, x, h));
    return d;
  }

  span(a) { return (a.wide ??= Math.max(this.wall(a.s, 1, 12) - this.mid(a.s), this.mid(a.s) - this.wall(a.s, -1, 12)) + 5); }

  toArch(a, s, x, h) { const R = this.span(a); const H = a.high + a.r; const dx = (x - this.mid(a.s)) / R; const e = Math.hypot(dx, h / H); const across = Math.abs(e - 1) * (e > 1e-3 ? Math.hypot(dx * R, h) / e : H); return Math.hypot(across, s - a.s) - a.r; }
}

export class Flyer {
  constructor(c, x = 0) { Object.assign(this, { c, s: 0, x: c.mid(0) + x, y: c.bottom(0) + 62, a: 0, b: 0.02, v: 7, roll: 0, ring: 0, got: 0, row: 0, points: 0, near: 0, close: 0, best: 99, hits: 0, safe: 1, t: 0, done: false, over: '', news: [], gap: 30 }); }

  // steer −1..1; dive −1 (slow, flat) .. 1 (steep, fast)
  step(h, steer, dive) {
    if (this.done) return;
    const { c } = this;
    this.t += h;
    this.safe = Math.max(0, this.safe - h);
    const high = this.y - c.bottom(this.s);
    // Slow means sinking; high above the canyon the air pulls down.
    let want = 0.36 + dive * (dive > 0 ? 0.36 : 0.27);
    // The leap off the rock: the first second only gathers speed.
    const leap = this.t < LEAP;
    if (leap) this.v += 20 * h;
    want += (leap ? 0 : Math.max(0, 25 - this.v) * 0.045) + Math.max(0, high - c.o.rim * 0.66) * 0.02;
    this.b += Math.max(-1.5 * h, Math.min(1.5 * h, want - this.b));
    this.v += (G * Math.sin(this.b) - this.v * this.v * 0.0024 - Math.abs(this.roll) * 1.1) * h;
    this.v = Math.max(leap ? 5 : 16, Math.min(66, this.v));
    this.roll += (steer - this.roll) * Math.min(1, h * 5.5);
    const along = Math.atan2(c.mid(this.s + 14) - c.mid(this.s - 6), 20);
    this.a += this.roll * 1.05 * h + (along - this.a) * (1 - Math.min(1, Math.abs(this.roll) * 1.6)) * 0.95 * h;
    this.a = Math.max(-1.15, Math.min(1.15, this.a));
    const s0 = this.s;
    const x0 = this.x;
    const y0 = this.y;
    const f = this.v * Math.cos(this.b);
    this.s += f * Math.cos(this.a) * h;
    this.x += f * Math.sin(this.a) * h;
    this.y -= this.v * Math.sin(this.b) * h;
    const q = c.rings[this.ring];
    if (q && this.s >= q.s) {
      const k = (q.s - s0) / Math.max(1e-6, this.s - s0);
      const d = Math.hypot(x0 + (this.x - x0) * k - q.x, y0 + (this.y - y0) * k - c.bottom(q.s) - q.h);
      if (d < q.r + 0.4) { this.got += 1; this.row += 1; const p = 36 + Math.min(6, this.row - 1) * 7 + (d < q.r * 0.35 ? 12 : 0); this.points += p; this.v = Math.min(66, this.v + 2.5); this.news.push(['ring', this.row, p, d < q.r * 0.35]); } else { this.row = 0; this.news.push(['miss']); }
      this.ring += 1;
    }
    const d = c.air(this.s, this.x, this.y);
    this.gap = d;
    if (d < 0.75 && this.safe <= 0) { this.hit(); return; }
    // Nerve pays: the closer to the rock, the more.
    if (d < 11 && this.safe <= 0) { this.near += h; const p = (11.5 - d) * 6.5 * h; this.close += p; this.points += p; if (d < this.best) this.best = d; } else if (this.near > 0.7) { this.news.push(['near', this.near, this.best]); this.near = 0; this.best = 99; } else { this.near = 0; this.best = 99; }
    if (this.s >= c.long) { this.done = true; this.over = 'home'; }
  }

  // The small parachute opens, and he goes on from the last ring.
  hit() {
    const { c } = this;
    this.hits += 1;
    this.row = 0;
    this.news.push(['hit', this.hits]);
    const q = c.rings[Math.max(0, this.ring - 1)];
    let at = this.ring ? Math.min(this.s, q.s + 12) : 0;
    // The same rock twice: the wind carries him past it.
    if (Math.abs((this.fell ?? -999) - this.s) < 50) at = this.s + 55;
    this.fell = this.s;
    while (this.ring < c.rings.length && c.rings[this.ring].s <= at) this.ring += 1;
    // Where there is the most air
    let best = -1;
    for (const x of [q.x, c.mid(at), c.mid(at) - 6, c.mid(at) + 6]) for (const h of [this.ring ? q.h + 3 : 62, 28, 44]) { const d = c.air(at + 8, x, c.bottom(at + 8) + h); if (d > best + 2) { best = d; this.x = x; this.y = c.bottom(at) + h; } }
    this.s = at;
    this.a = Math.atan2(c.mid(at + 14) - c.mid(at - 6), 20);
    this.b = 0.3; this.v = 30; this.roll = 0; this.near = 0; this.best = 99; this.safe = 2.2; this.t += 1.5;
  }

  // Flies by itself: towards the next ring, away from rock. skill 0..1
  mind(skill = 1) {
    const { c } = this;
    const q = c.rings[this.ring];
    const far = Math.max(9, (q ? q.s : c.long + 60) - this.s);
    let x = q ? q.x : c.mid(this.s + 60);
    let y = q ? c.bottom(q.s) + q.h : c.bottom(this.s + 60) + 40;
    x += Math.sin(this.t * 1.3) * (1 - skill) * 7;
    y += Math.cos(this.t * 0.9) * (1 - skill) * 6;
    let a = Math.atan2(x - this.x, far);
    // Feel ahead for the walls.
    for (const t of [0.7, 1.3, 1.9]) {
      const s = this.s + this.v * t * 0.9;
      const px = this.x + Math.tan(this.a) * (s - this.s);
      const h = Math.max(1, this.y - Math.tan(this.b) * (s - this.s) - c.bottom(s));
      const l = px - c.wall(s, -1, h);
      const r = c.wall(s, 1, h) - px;
      if (l < 6) a += (6 - l) * 0.06 / t; else if (r < 6) a -= (6 - r) * 0.06 / t;
      for (const p of c.posts) if (Math.abs(p.s - s) < 16 && Math.abs(px - p.x) < p.r + 4) a += (px > p.x ? 1 : -1) * 0.2 / t;
    }
    const b = Math.atan2(this.y - y, far);
    return [Math.max(-1, Math.min(1, (a - this.a) * 3.4)), Math.max(-1, Math.min(1, (b - 0.36) * 4))];
  }
}
