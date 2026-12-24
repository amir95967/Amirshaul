// Miniature golf on the roofs: a ball, floors at different heights, walls, and things that turn.
export const R = 0.032;
export const CUP = 0.075;
export const STEP = 1 / 240;
const G = 9.81;
const TURF = 0.95; // how fast the ball slows on the grass
const SAND = 7;

// Floors: [x0, z0, x1, z1, height] or [x0, z0, x1, z1, from, to, 'x' | 'z'] for a slope that goes
// from the first height at the smaller side to the second at the larger one.
// open: sides without a wall. box: [x, z, width, depth, turn]. post: [x, z, radius]. sand: rectangles.
// fan: [x, z, length, speed, start]. slide: [x, z, width, depth, reach, speed, axis].
export const HOLES = [
  { par: 2, tee: [0, -0.6], cup: [0, -6.2], floor: [[-1, -7, 1, 0, 0]] },
  { par: 2, tee: [0, -0.6], cup: [4.2, -4.1], floor: [[-1, -5, 1, 0, 0], [1, -5, 5, -3.2, 0]], post: [[1.2, -4.8, 0.12]] },
  { par: 3, tee: [0, -0.6], cup: [0, -7.4], floor: [[-1.3, -8.2, 1.3, 0, 0]], box: [[0, -4, 1.2, 0.8, 0]] },

  { par: 3, tee: [0, -0.6], cup: [0.3, -7.4], floor: [[-1, -3, 1, 0, 0], [-1, -5.2, 1, -3, 0.55, 0, 'z'], [-1, -8.2, 1, -5.2, 0.55]] },
  { par: 3, tee: [1.2, -0.6], cup: [-1.3, -7.6], floor: [[-2, -8.4, 2, 0, 0]], box: [[-0.75, -2.6, 2.5, 0.34, 0], [0.75, -5.3, 2.5, 0.34, 0]] },
  { par: 3, tee: [0, -0.6], cup: [3.2, -0.8], floor: [[-1, -4, 1, 0, 0], [-1, -6, 4.2, -4, 0], [2.2, -4, 4.2, 0, 0]], sand: [[1.1, -5.9, 2.1, -4.7]], post: [[3.2, -2.4, 0.16]] },

  { par: 3, tee: [0, -0.6], cup: [0, -8.6], floor: [[-1, -2, 1, 0, 0.5], [-1, -3.6, 1, -2, 0, 0.5, 'z'], [-1, -5.4, 1, -3.6, 0], [-1, -7, 1, -5.4, 0.42, 0, 'z'], [-1, -9.4, 1, -7, 0.42]] },
  { par: 3, tee: [0, -0.6], cup: [0, -7.9], floor: [[-1.6, -8.8, 1.6, 0, 0]], post: [[0, -2.6, 0.13], [-0.8, -3.9, 0.13], [0.8, -3.9, 0.13], [0, -5.2, 0.13], [-0.9, -6.4, 0.13], [0.9, -6.4, 0.13]] },
  { par: 3, tee: [0, -0.6], cup: [0, -8.2], floor: [[-2, -2, 2, 0, 0], [-0.32, -6, 0.32, -2, 0], [1.2, -6, 2, -2, 0], [-2, -9, 2, -6, 0]], open: [[-0.32, -6, -0.32, -2], [0.32, -6, 0.32, -2]], deep: true },

  { par: 3, tee: [0, -0.6], cup: [0, -7.8], floor: [[-1.2, -8.6, 1.2, 0, 0]], fan: [[0, -4.2, 1.02, 1.5, 0]] },
  { par: 3, tee: [0, -0.6], cup: [-4, -6], floor: [[-1.1, -7, 1.1, 0, 0], [-5, -7, -1.1, -5, 0]], slide: [[0, -3.3, 0.9, 0.3, 0.62, 1.5, 'x']], post: [[-2.6, -6, 0.15]] },
  { par: 4, tee: [0, -0.6], cup: [0, -9.4], floor: [[-1.4, -10.2, 1.4, 0, 0]], fan: [[-0.55, -3.2, 0.72, 1.7, 0], [0.55, -5.6, 0.72, -1.9, 1]], box: [[0, -7.6, 1, 0.3, 0]] },

  { par: 3, tee: [0, -0.6], cup: [0, -8.6], floor: [[-1, -2.6, 1, 0, 0], [-1, -4, 1, -2.6, 0.34, 0, 'z'], [-1.5, -9.6, 1.5, -5.1, 0]], open: [[-1, -4, 1, -4], [-1.5, -5.1, 1.5, -5.1]], deep: true },
  { par: 4, tee: [0, -0.6], cup: [3.4, -7.6], floor: [[-1, -2.4, 1, 0, 0], [-1, -3.8, 1, -2.4, 0.34, 0, 'z'], [-1.5, -8.6, 1.5, -5, 0.05], [1.5, -8.6, 4.4, -6.6, 0.05]], open: [[-1, -3.8, 1, -3.8], [-1.5, -5, 1.5, -5]], deep: true, slide: [[2.3, -7.6, 0.28, 0.8, 0.5, 1.4, 'z']] },
  { par: 4, tee: [0, -0.6], cup: [0, -12.4], floor: [[-1, -2, 1, 0, 0], [-1, -3.4, 1, -2, 0.34, 0, 'z'], [-1.3, -6.2, 1.3, -4.4, 0], [-1.3, -7.6, 1.3, -6.2, 0.34, 0, 'z'], [-1.5, -13.4, 1.5, -8.6, 0]], open: [[-1, -3.4, 1, -3.4], [-1.3, -4.4, 1.3, -4.4], [-1.3, -7.6, 1.3, -7.6], [-1.5, -8.6, 1.5, -8.6]], deep: true, post: [[0, -10.4, 0.16]] },

  { par: 3, tee: [0, -0.6], cup: [0, -6.9], floor: [[-1.2, -3, 1.2, 0, 0], [-1.2, -5.4, 1.2, -3, 0.95, 0, 'z'], [-1.2, -7.8, 1.2, -5.4, 0.95]] },
  { par: 4, tee: [0, -0.6], cup: [2, -3.6], floor: [[-1, -8, 1, 0, 0], [1, -8, 5, -6, 0], [3, -6, 5, -1, 0], [1.15, -4.4, 3, -2.8, 0]], fan: [[4, -4.8, 0.78, 1.4, 0]], post: [[0, -4, 0.2]] },
  { par: 5, tee: [0, -0.6], cup: [-3.4, -12.6], floor: [[-1.2, -4.4, 1.2, 0, 0], [-1.2, -5.8, 1.2, -4.4, 0.36, 0, 'z'], [-1.6, -11.6, 1.6, -7, 0.05], [-1.6, -13.6, 1.6, -11.6, 0.05], [-4.4, -13.6, -1.6, -11.6, 0.05]], open: [[-1.2, -5.8, 1.2, -5.8], [-1.6, -7, 1.6, -7]], deep: true, fan: [[0, -2.7, 0.95, 1.3, 0], [0, -10, 0.95, -1.5, 1]], slide: [[-2.4, -12.6, 0.28, 0.8, 0.5, 1.5, 'z']] },
];

const eq = (a, b) => Math.abs(a - b) < 1e-6;

// The walls around the floors: every side that does not touch another floor and was not left open.
export function walls(h) {
  const out = [];
  const sides = h.floor.flatMap(([x0, z0, x1, z1], f) => [[0, x0, z0, z1, f, -1], [0, x1, z0, z1, f, 1], [1, z0, x0, x1, f, -1], [1, z1, x0, x1, f, 1]]);
  for (const [axis, at, a, b, f, dir] of sides) {
    let parts = [[a, b]];
    const cut = (p, q) => { parts = parts.flatMap(([m, n]) => [[m, Math.min(n, p)], [Math.max(m, q), n]].filter(([u, v]) => v - u > 1e-6)); };
    for (const [ax, at2, a2, b2, f2, dir2] of sides) if (f2 !== f && ax === axis && eq(at2, at) && dir2 === -dir) cut(a2, b2);
    for (const [x0, z0, x1, z1] of h.open || []) { if (axis === 0 && eq(x0, x1) && eq(x0, at)) cut(Math.min(z0, z1), Math.max(z0, z1)); if (axis === 1 && eq(z0, z1) && eq(z0, at)) cut(Math.min(x0, x1), Math.max(x0, x1)); }
    for (const [m, n] of parts) out.push(axis === 0 ? { x0: at, z0: m, x1: at, z1: n, f, dir, axis } : { x0: m, z0: at, x1: n, z1: at, f, dir, axis });
  }
  return out;
}

export class Course {
  constructor(n) {
    this.h = HOLES[n];
    this.walls = walls(this.h);
    this.t = 0;
    const [x, z] = this.h.tee;
    this.ball = { x, z, y: this.ground(x, z).y, vx: 0, vy: 0, vz: 0, on: true };
    this.safe = [x, z];
    this.state = 'ready'; // ready | roll | in | lost
  }

  // The height and slope of the floor under a point; nothing where there is no floor.
  ground(x, z) {
    let best = null;
    for (const [x0, z0, x1, z1, a, b, way] of this.h.floor) {
      if (x < x0 - 1e-9 || x > x1 + 1e-9 || z < z0 - 1e-9 || z > z1 + 1e-9) continue;
      const g = b === undefined ? { y: a, gx: 0, gz: 0 } : way === 'z' ? { y: a + ((b - a) * (z - z0)) / (z1 - z0), gx: 0, gz: (b - a) / (z1 - z0) } : { y: a + ((b - a) * (x - x0)) / (x1 - x0), gx: (b - a) / (x1 - x0), gz: 0 };
      if (!best || g.y > best.y) best = g;
    }
    return best;
  }

  putt(vx, vz) { const b = this.ball; b.vx = vx; b.vz = vz; b.vy = 0; b.on = true; this.safe = [b.x, b.z]; this.state = 'roll'; this.bumps = []; this.quiet = 0; }

  // Turning blades and sliding boxes at a moment: oriented boxes with the speed of their surface
  movers(t = this.t) {
    const out = [];
    for (const [x, z, l, s, a] of this.h.fan || []) out.push({ x, z, w: l * 2, d: 0.09, a: a + s * t, spin: s });
    for (const [x, z, w, d, reach, s, axis] of this.h.slide || []) { const k = Math.sin(t * s) * reach; const v = Math.cos(t * s) * s * reach; out.push(axis === 'x' ? { x: x + k, z, w, d, a: 0, vx: v, vz: 0 } : { x, z: z + k, w, d, a: 0, vx: 0, vz: v }); }
    return out;
  }

  bounce(b, nx, nz, over, e, wx = 0, wz = 0) {
    b.x += nx * over; b.z += nz * over;
    const v = (b.vx - wx) * nx + (b.vz - wz) * nz;
    if (v < 0) { b.vx -= v * (1 + e) * nx; b.vz -= v * (1 + e) * nz; if (this.bumps && this.bumps.length < 80 && v < -0.15) this.bumps.push(-v); }
  }

  box(b, o, e = 0.62) {
    const c = Math.cos(o.a);
    const s = Math.sin(o.a);
    const dx = b.x - o.x;
    const dz = b.z - o.z;
    const u = dx * c + dz * s;
    const v = -dx * s + dz * c;
    const px = Math.max(-o.w / 2, Math.min(o.w / 2, u));
    const pz = Math.max(-o.d / 2, Math.min(o.d / 2, v));
    let nx = u - px;
    let nz = v - pz;
    let q = Math.sqrt(nx * nx + nz * nz);
    if (q >= R) return;
    if (q < 1e-9) { const a = o.w / 2 - Math.abs(u); const k = o.d / 2 - Math.abs(v); if (a < k) { nx = Math.sign(u) || 1; nz = 0; q = -a; } else { nx = 0; nz = Math.sign(v) || 1; q = -k; } } else { nx /= q; nz /= q; }
    const wx = (o.vx || 0) + (o.spin ? -o.spin * dz : 0);
    const wz = (o.vz || 0) + (o.spin ? o.spin * dx : 0);
    this.bounce(b, nx * c - nz * s, nx * s + nz * c, R - q, e, wx, wz);
  }

  step() {
    this.t += STEP;
    if (this.state !== 'roll') return;
    const b = this.ball;
    const h = STEP;
    const { cup } = this.h;
    const g = this.ground(b.x, b.z);
    const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (b.on && g) {
      const sand = this.h.sand?.some(([x0, z0, x1, z1]) => b.x > x0 && b.x < x1 && b.z > z0 && b.z < z1);
      const slow = (sand ? SAND : TURF) * h;
      const k = v > slow ? 1 - slow / v : 0;
      b.vx = b.vx * k - g.gx * G * 0.714 * h;
      b.vz = b.vz * k - g.gz * G * 0.714 * h;
    } else b.vy -= G * h;
    const up = b.on && g ? g.gx * b.vx + g.gz * b.vz : 0;
    b.x += b.vx * h;
    b.z += b.vz * h;
    const n = this.ground(b.x, b.z);
    if (b.on) {
      // Off the end of a ramp or over an edge it flies.
      if (!n || n.y < b.y + up * h - 0.006) { b.on = false; b.vy = up; b.y += up * h; } else b.y = n.y;
    } else {
      b.y += b.vy * h;
      if (n && b.y <= n.y && b.y > n.y - 0.12) { b.y = n.y; if (b.vy < -0.7) { this.bumps.push(-b.vy * 0.6); b.vy *= -0.36; b.vx *= 0.92; b.vz *= 0.92; } else { b.on = true; b.vy = 0; } }
      if (b.y < -5) { this.state = 'lost'; return; }
    }
    if (!n && b.y < -0.06) {
      // Below the edge: the side of a house stops it
      for (const [x0, z0, x1, z1] of this.h.floor) if (b.x > x0 - R && b.x < x1 + R && b.z > z0 - R && b.z < z1 + R) { b.vx *= 0.9; b.vz *= -0.2; }
    }
    if (n || b.y > -0.05) {
      for (const w of this.walls) {
        const [f0, , , , a0, a1] = this.h.floor[w.f];
        const top = Math.max(a0, a1 ?? a0) + 0.13;
        if (f0 === undefined || b.y > top) continue;
        const ex = w.x1 - w.x0;
        const ez = w.z1 - w.z0;
        let t = ((b.x - w.x0) * ex + (b.z - w.z0) * ez) / (ex * ex + ez * ez);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = b.x - w.x0 - ex * t;
        const dz = b.z - w.z0 - ez * t;
        const q = Math.sqrt(dx * dx + dz * dz);
        const side = w.axis === 0 ? dx * w.dir : dz * w.dir;
        if (q < R && q > 0 && (side <= 0 || t === 0 || t === 1)) this.bounce(b, dx / q, dz / q, R - q, 0.66);
        else if (side > 0 && side < 0.06 && t > 0 && t < 1) this.bounce(b, w.axis === 0 ? -w.dir : 0, w.axis === 0 ? 0 : -w.dir, side + R, 0.66);
      }
      for (const [x, z, r] of this.h.post || []) { const dx = b.x - x; const dz = b.z - z; const q = Math.sqrt(dx * dx + dz * dz); if (q < r + R && q > 0) this.bounce(b, dx / q, dz / q, r + R - q, 0.72); }
      for (const [x, z, w, d, a] of this.h.box || []) this.box(b, { x, z, w, d, a });
      for (const o of this.movers()) this.box(b, o, 0.4);
    }
    // The cup: slow enough falls in, a little too fast is turned aside
    const dx = cup[0] - b.x;
    const dz = cup[1] - b.z;
    const q = Math.sqrt(dx * dx + dz * dz);
    if (b.on && q < CUP) {
      const s = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
      if (s < 1.15 + (1 - q / CUP) * 1.5) { this.state = 'in'; return; }
      b.vx += (dx / q) * 9 * h; b.vz += (dz / q) * 9 * h;
    }
    if (b.on && b.vx * b.vx + b.vz * b.vz < 0.0012 && n && n.gx === 0 && n.gz === 0) { this.quiet += h; if (this.quiet > 0.12) { b.vx = 0; b.vz = 0; this.state = 'ready'; } } else this.quiet = 0;
    if (this.t > 1e6) this.t = 0;
  }

  back() { const b = this.ball; [b.x, b.z] = this.safe; b.y = this.ground(b.x, b.z).y; b.vx = 0; b.vy = 0; b.vz = 0; b.on = true; this.state = 'ready'; }

  clone() { const c = Object.create(Course.prototype); Object.assign(c, this, { ball: { ...this.ball }, safe: [...this.safe], bumps: [] }); return c; }

  // Tries many putts and gives the one that ends nearest to the cup. For testing, and to know that a hole can be done.
  best(tries = 220, r = Math.random) {
    let top = null;
    for (let i = 0; i < tries; i += 1) {
      const c = this.clone();
      const near = i < tries * 0.45;
      const a = near ? Math.atan2(this.h.cup[0] - this.ball.x, this.h.cup[1] - this.ball.z) + (r() - 0.5) * 0.9 : top && i > tries * 0.75 ? top.a + (r() - 0.5) * 0.08 : r() * Math.PI * 2;
      const v = top && i > tries * 0.75 ? top.v * (0.94 + r() * 0.12) : 0.9 + r() * 6;
      c.putt(Math.sin(a) * v, Math.cos(a) * v);
      for (let k = 0; k < 240 * 14 && c.state === 'roll'; k += 1) c.step();
      const d = c.state === 'in' ? -1 : c.state !== 'ready' ? 99 : this.along(c.ball);
      if (!top || d < top.d) top = { d, a, v };
      if (d === -1) break;
    }
    return top;
  }

  // The way left to the cup, over the floors
  along(b) {
    const mid = this.h.floor.map(([x0, z0, x1, z1]) => [(x0 + x1) / 2, (z0 + z1) / 2]);
    const at = (x, z) => this.h.floor.findIndex(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
    const last = this.h.floor.length - 1;
    const goal = at(...this.h.cup);
    const here = Math.max(0, at(b.x, b.z));
    if (here === goal) return Math.hypot(b.x - this.h.cup[0], b.z - this.h.cup[1]);
    return 6 + Math.abs(goal - here) * 5 + Math.hypot(b.x - mid[Math.min(last, here + 1)][0], b.z - mid[Math.min(last, here + 1)][1]);
  }
}
