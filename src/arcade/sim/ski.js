// A slope as a formula: how high the snow is at every spot, what stands on it, and how a skier goes down.
const G = 9.81;
export const STAGES = [
  { long: 1700, steep: 0.2, half: 26, trees: 0.35, rocks: 0, ramps: 3, swing: 9, slide: [9.7, 11.9] },
  { long: 1800, steep: 0.23, half: 21, trees: 1, rocks: 0.1, ramps: 3, swing: 14, inside: 0.5, slide: [10.8, 13.2] },
  { long: 2150, steep: 0.3, half: 22, trees: 0.6, rocks: 0.5, ramps: 5, swing: 13, inside: 0.2, slide: [13.6, 16.5] },
  { long: 1900, steep: 0.24, half: 21, trees: 0.8, rocks: 0.5, ramps: 3, swing: 14, inside: 0.42, slide: [12.0, 14.6], storm: true },
  { long: 2150, steep: 0.27, half: 24, trees: 0, rocks: 0.9, ramps: 3, swing: 14, inside: 0.3, cracks: 6, slide: [13.2, 16.1] },
  { long: 2700, steep: 0.34, half: 19, trees: 0.9, rocks: 0.9, ramps: 7, swing: 15, inside: 0.62, cracks: 2, slide: [15.9, 19.4] },
];
const dice = (seed) => { let a = (Math.floor(seed) * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RAMP = 11; // metres of a jump before its edge
export const CRACK = 7;

export class Slope {
  constructor(n, seed) {
    const o = STAGES[n];
    Object.assign(this, { o, n, long: o.long });
    const r = dice(seed + 7);
    this.w = [r() * 6, r() * 6, r() * 6, r() * 6];
    // The middle line: how far down each metre is
    const top = [];
    let y = 0;
    for (let s = 0; s <= o.long + 420; s += 1) {
      top.push(y);
      const flat = s < 44 ? 1.9 - (s / 44) * 0.9 : s > o.long + 20 ? Math.max(0.03, 1 - (s - o.long - 20) / 90) : 1;
      y -= o.steep * flat * (1 + 0.34 * Math.sin(s / 61 + this.w[0]) + 0.2 * Math.sin(s / 23 + this.w[1]));
    }
    this.top = top;
    this.gates = [];
    this.things = []; // { k: tree | rock, s, x, r, z }
    this.ramps = [];
    this.cracks = [];
    // Jumps and cracks first, then gates around them
    for (let i = 0; i < o.ramps; i += 1) this.ramps.push({ s: 170 + ((i + 0.3 + r() * 0.4) * (o.long - 330)) / o.ramps, x: (r() - 0.5) * o.half * 0.7, w: 4.4, h: 1.5 + r() * 0.9 });
    for (let i = 0; i < (o.cracks || 0); i += 1) {
      const s = 260 + ((i + 0.25 + r() * 0.4) * (o.long - 420)) / o.cracks;
      if (this.ramps.some((q) => Math.abs(q.s - s) < 60)) { this.ramps = this.ramps.filter((q) => Math.abs(q.s - s) >= 60); }
      const x = (r() - 0.5) * o.half * 0.8;
      this.cracks.push({ s, x });
      this.ramps.push({ s: s - RAMP - 0.6, x, w: 6.5, h: 1.5, over: true });
    }
    let side = r() < 0.5 ? -1 : 1;
    let gx = 0;
    for (let s = 85; s < o.long - 25; s += 40 + r() * 16) {
      const near = this.ramps.find((q) => s > q.s - 24 && s < q.s + 48);
      if (near) { s = near.s + 50; gx = near.x; }
      if (s > o.long - 25) break;
      gx = Math.max(-o.half + 7, Math.min(o.half - 7, gx * 0.35 + side * (0.5 + r() * 0.5) * o.swing));
      // The last gate before a crack points at the only way over it.
      const over = this.ramps.find((q) => q.over && q.s > s && q.s < s + 66);
      if (over) gx = over.x;
      this.gates.push({ s, x: gx, w: 6.2 - n * 0.25, c: this.gates.length % 2 });
      side = -side;
    }
    const clear = (s, x, gap) => !this.gates.some((g, i) => { const h = this.gates[i + 1] || g; const k = h === g ? 0 : (s - g.s) / (h.s - g.s); return s > g.s - 14 && s < h.s + 14 && Math.abs(x - (g.x + (h.x - g.x) * Math.min(1, Math.max(0, k)))) < gap; }) && !this.ramps.some((q) => s > q.s - 32 && s < q.s + 46 && Math.abs(x - q.x) < q.w + 3) && s > 60 && s < o.long - 18;
    // The forest at the sides, and what stands on the way itself
    for (let s = -40; s < o.long + 330; s += 3.4) for (const e of [-1, 1]) if (r() < o.trees * 0.95 + 0.08) this.things.push({ k: o.trees || r() < 0.4 ? 'tree' : 'rock', s: s + r() * 3, x: e * (o.half + 2.5 + r() ** 1.6 * 30), r: 0.55, z: 0.75 + r() * 0.75 });
    for (let s = 70; s < o.long - 20; s += 11) {
      if (r() < (o.inside || 0) * 1.1) { const x = (r() - 0.5) * 2 * (o.half - 1.5); const q = s + r() * 9; if (clear(q, x, 7)) this.things.push({ k: o.trees && r() < o.trees / (o.trees + o.rocks) ? 'tree' : 'rock', s: q, x, r: 0.6, z: 0.7 + r() * 0.5 }); }
    }
    this.things.sort((a, b) => a.s - b.s);
    this.gates.forEach((g, i) => { g.i = i; });
  }

  // The snow without the built jumps
  land(s, x) {
    const i = Math.max(0, Math.min(this.top.length - 2, Math.floor(s)));
    const k = s - i;
    const y = this.top[i] + (this.top[i + 1] - this.top[i]) * k;
    const { w } = this;
    const a = Math.abs(x);
    const bank = soft(this.o.half - 3, this.o.half + 26, a) * 13 + a * 0.012;
    return y + bank + 0.34 * Math.sin(s / 7.3 + w[2] + x / 9) * Math.sin(x / 6.1 + w[3]) + 0.16 * Math.sin(x / 2.7 + s / 5);
  }

  high(s, x) {
    let y = this.land(s, x);
    for (const q of this.ramps) if (s > q.s && s < q.s + RAMP && Math.abs(x - q.x) < q.w) { const k = (s - q.s) / RAMP; y += q.h * k * k; }
    return y;
  }

  hole(s, x) { return this.cracks.some((c) => s > c.s && s < c.s + CRACK && Math.abs(x) < this.o.half + 14); }

  // Where the avalanche is after t seconds
  snow(t) { const [a, b] = this.o.slide; const k = Math.min(1, t / 60); return -110 + a * t + ((b - a) * t * k) / 2 + (t > 60 ? ((b - a) * (t - 60)) / 2 : 0); }
}

export class Skier {
  constructor(slope, x = 0) { Object.assign(this, { slope, s: 0, x, a: 0, v: 3.4, y: slope.high(0, x), vy: 0, air: 0, on: true, fall: 0, safe: 0, gate: 0, got: 0, row: 0, best: 0, jumps: 0, points: 0, t: 0, done: false, over: '', news: [], i: 0, tail: -110 }); }

  // steer −1..1; tuck: crouched low
  step(h, steer, tuck) {
    if (this.done) return;
    const { slope } = this;
    const { o } = slope;
    this.t += h;
    this.safe = Math.max(0, this.safe - h);
    if (this.fall > 0) { this.fall -= h; this.v = Math.max(1.5, this.v - 17 * h); steer = 0; if (this.fall <= 0) { this.safe = 1.6; this.a = 0; this.v = Math.max(this.v, 7); } }
    const s0 = this.s;
    // Turning: slower and wider the faster one goes
    const want = steer * (tuck ? 0.45 : 0.82);
    const rate = (this.on ? 2.7 : 0.7) * (tuck ? 0.62 : 1);
    this.a += Math.max(-rate * h, Math.min(rate * h, want - this.a));
    const e = 1.2;
    const g = slope.high(this.s, this.x);
    const fall = (slope.high(this.s + e, this.x) - slope.high(this.s - e, this.x)) / (2 * e);
    const across = (slope.high(this.s, this.x + e) - slope.high(this.s, this.x - e)) / (2 * e);
    const c = Math.cos(this.a);
    const n = Math.sin(this.a);
    if (this.on && this.fall <= 0) {
      const down = -(fall * c + across * n);
      const edge = Math.abs(want - this.a) * 5 + Math.abs(n) * 2.6;
      this.v += (G * 1.6 * down - 0.55 - edge * 0.3 * Math.min(1, this.v / 17) - this.v * this.v * (tuck ? 0.0044 : 0.0078)) * h;
      // A push with the poles gets him going.
      if (this.t < 1.2) this.v += 4.6 * h;
      this.v = Math.max(3.4, Math.min(41, this.v));
    }
    this.s += this.v * c * h;
    this.x += this.v * n * h - (this.on ? across * 2.2 * h : 0);
    const y1 = slope.high(this.s, this.x);
    if (this.on) {
      const vy = (y1 - g) / h;
      // Snow falls away faster than he does: off he goes.
      if (vy < this.rise - G * h * 2.6 && this.rise > -this.v * 0.9 && this.v > 9 && y1 < this.y + this.rise * h - 0.05) { this.on = false; this.vy = this.rise; this.air = 0; this.y += this.vy * h; } else { this.y = y1; this.rise = vy; }
    }
    if (!this.on) {
      this.vy -= G * h;
      this.y += this.vy * h;
      this.air += h;
      if (this.y <= y1) {
        this.y = y1; this.on = true; this.rise = (slope.high(this.s + 0.5, this.x) - y1) * 2 * this.v;
        if (this.air > 0.55) { const p = Math.round(this.air * 90); this.points += p; this.jumps += 1; this.news.push(['jump', this.air, p]); } else this.news.push(['land', this.air]);
        this.air = 0;
      }
    }
    if (Math.abs(this.x) > o.half + 13) { this.x = Math.sign(this.x) * (o.half + 13); this.a *= 0.4; }
    if (this.on && slope.hole(this.s, this.x) && this.s < o.long) { this.crash('crack'); this.s = slope.cracks.find((q) => this.s > q.s - 1 && this.s < q.s + CRACK + 1).s + CRACK + 1.5; this.y = slope.high(this.s, this.x); }
    // Gates
    const q = slope.gates[this.gate];
    if (q && this.s >= q.s) { const k = (q.s - s0) / Math.max(1e-6, this.s - s0); const x = this.x - (1 - k) * this.v * n * h; if (Math.abs(x - q.x) < q.w / 2) { this.got += 1; this.row += 1; this.best = Math.max(this.best, this.row); const p = 34 + Math.min(6, this.row - 1) * 6; this.points += p; this.v = Math.min(41, this.v + 0.9); this.news.push(['gate', this.row, p]); } else { this.row = 0; this.news.push(['miss', q.i]); } this.gate += 1; }
    // Trees and rocks
    const { things } = slope;
    while (this.i < things.length && things[this.i].s < this.s - 3) this.i += 1;
    if (this.safe <= 0 && this.fall <= 0) for (let j = this.i; j < things.length && things[j].s < this.s + 2; j += 1) { const t = things[j]; if (Math.abs(t.s - this.s) < 0.9 && Math.abs(t.x - this.x) < t.r + 0.42 && this.y - slope.land(t.s, t.x) < (t.k === 'tree' ? 3 : 1.1)) { this.crash(t.k); this.x = t.x + (Math.sign(this.x - t.x) || 1) * (t.r + 0.95); this.s = t.s - 0.6; break; } }
    // The avalanche never falls so far behind that one could forget it.
    this.tail = Math.max(this.tail, slope.snow(this.t), this.s - 165);
    if (this.s >= o.long) { this.done = true; this.over = 'home'; this.lead = this.s - this.tail; return; }
    if (this.tail > this.s - 1) { this.done = true; this.over = 'snow'; }
  }

  crash(why) { this.fall = 1.35; this.row = 0; this.crashes = (this.crashes || 0) + 1; this.v *= 0.45; this.on = true; this.news.push(['crash', why]); }

  // Finds the way by itself: through the next gate, around what is in front.
  mind(skill = 1) {
    const { slope } = this;
    const g = slope.gates[this.gate];
    const r = slope.ramps.find((q) => q.over && q.s + RAMP > this.s && q.s < this.s + 75);
    const to = r ? r.x : g ? g.x : 0;
    const far = Math.max(5, (r ? r.s : g ? g.s : slope.long) - this.s);
    let x = to + Math.sin(this.t * 1.7) * (1 - skill) * 3;
    for (let j = this.i; j < slope.things.length && slope.things[j].s < this.s + this.v * 1.5; j += 1) { const t = slope.things[j]; if (t.s < this.s) continue; const k = (t.s - this.s) / far; const at = this.x + (x - this.x) * Math.min(1, k); if (Math.abs(at - t.x) < 1.7) { x = t.x + (at > t.x ? 2.4 : -2.4) / Math.max(0.35, k); break; } }
    const a = Math.atan2(x - this.x, far * 0.72);
    return [Math.max(-1, Math.min(1, a * 1.25 + (a - this.a) * 1.6)), Math.abs(a) < 0.1 && far > 14];
  }
}
