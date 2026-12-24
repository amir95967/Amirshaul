// A billiard table: sixteen balls, six pockets, and nothing but + − × ÷ and roots, so that it runs the same everywhere.
export const R = 0.0286;
export const STEP = 1 / 480;
const G = 9.81;
const SLIP = 0.21 * G; // sliding on the cloth
const ROLL = 0.3; // what rolling costs, a little more than on a real table so that nobody waits
const BOUNCE = 0.8;
const KNOCK = 0.955;

export class Table {
  // len, wid: the playing field in metres; tight: how much narrower the pockets are
  constructor({ len = 2.24, wid = 1.12, tight = 1 } = {}) {
    Object.assign(this, { len, wid, tight });
    const L = len / 2;
    const W = wid / 2;
    const c = 0.062 * tight; // half the mouth of a corner pocket, along each rail
    const s = 0.066 * tight; // half the mouth of a side pocket
    const out = 0.045;
    this.pockets = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.pockets.push({ x: x * (W + 0.016), z: z * (L + 0.016), r: 0.058 });
    for (const x of [-1, 1]) this.pockets.push({ x: x * (W + 0.034), z: 0, r: 0.052 });
    // Each cushion: its nose, and the two slanted ends that lead into the pockets
    this.rails = [];
    const rail = (a, b, back) => { const p = [[a[0] + back[0][0], a[1] + back[0][1]], a, b, [b[0] + back[1][0], b[1] + back[1][1]]]; this.rails.push(p); };
    for (const x of [-1, 1]) for (const z of [-1, 1]) rail([x * W, z * (L - c * 1.414)], [x * W, z * s], [[x * out, z * out], [x * out, -z * out * 0.32]]);
    for (const z of [-1, 1]) rail([-(W - c * 1.414), z * L], [W - c * 1.414, z * L], [[-out, z * out], [out, z * out]]);
    this.edges = this.rails.flatMap((p) => [[p[0], p[1]], [p[1], p[2]], [p[2], p[3]]]);
    this.balls = [];
  }

  // n coloured balls and the white one, which is always ball 0
  rack(n, r) {
    const L = this.len / 2;
    this.balls = [{ i: 0, x: 0, z: L * 0.5, vx: 0, vz: 0, sx: 0, sz: 0, in: true }];
    const ids = Array.from({ length: 15 }, (_, i) => i + 1);
    for (let i = ids.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const list = ids.slice(0, n);
    if (n === 5) {
      // Spread around, each with a way to a pocket
      const W = this.wid / 2;
      [[-0.55, -0.55], [0.5, -0.72], [0.05, -0.36], [-0.62, 0.06], [0.6, -0.1]].forEach(([x, z], k) => this.balls.push({ i: list[k], x: x * W + (r() - 0.5) * 0.06, z: z * L + (r() - 0.5) * 0.06, vx: 0, vz: 0, sx: 0, sz: 0, in: true }));
      return;
    }
    // A triangle, or a diamond of nine
    const rows = n === 9 ? [1, 2, 3, 2, 1] : [1, 2, 3, 4, 5];
    let k = 0;
    const d = R * 2.004;
    rows.forEach((m, row) => { for (let q = 0; q < m && k < n; q += 1) { this.balls.push({ i: list[k], x: (q - (m - 1) / 2) * d + (r() - 0.5) * 0.0003, z: -L * 0.42 - row * d * 0.8661, vx: 0, vz: 0, sx: 0, sz: 0, in: true }); k += 1; } });
  }

  get cue() { return this.balls[0]; }

  // dir: a direction of length 1; spin: 1 follow, 0 middle, −1 draw
  hit(dx, dz, v, spin = 0) { const c = this.cue; c.vx = dx * v; c.vz = dz * v; const k = spin > 0 ? 1.25 * spin : spin * 0.95; c.sx = dx * v * k; c.sz = dz * v * k; this.t = 0; this.potted = []; this.first = 0; this.knocks = []; }

  get still() { return this.balls.every((b) => !b.in || (b.vx === 0 && b.vz === 0)); }

  step() {
    const { balls } = this;
    const h = STEP;
    this.t += h;
    for (const b of balls) {
      if (!b.in) continue;
      const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
      const gx = b.vx - b.sx;
      const gz = b.vz - b.sz;
      const g = Math.sqrt(gx * gx + gz * gz);
      if (v === 0 && g < 1e-3) { b.sx = 0; b.sz = 0; continue; }
      if (g > 0.012) {
        // Sliding: the cloth pulls the speed and the spin towards each other.
        const a = (SLIP * h) / g;
        b.vx -= gx * a; b.vz -= gz * a;
        b.sx += gx * a * 2.5; b.sz += gz * a * 2.5;
      } else {
        const k = v > ROLL * h ? 1 - (ROLL * h) / v : 0;
        b.vx *= k; b.vz *= k;
        b.sx = b.vx; b.sz = b.vz;
      }
      b.x += b.vx * h;
      b.z += b.vz * h;
      if (b.vx * b.vx + b.vz * b.vz < 1.6e-5 && g < 0.02) { b.vx = 0; b.vz = 0; b.sx = 0; b.sz = 0; }
    }
    for (let i = 0; i < balls.length; i += 1) {
      const a = balls[i];
      if (!a.in) continue;
      for (let j = i + 1; j < balls.length; j += 1) {
        const b = balls[j];
        if (!b.in) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const q = dx * dx + dz * dz;
        if (q >= 4 * R * R || q === 0) continue;
        const d = Math.sqrt(q);
        const nx = dx / d;
        const nz = dz / d;
        const over = (2 * R - d) / 2;
        a.x -= nx * over; a.z -= nz * over; b.x += nx * over; b.z += nz * over;
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (rel <= 0) continue;
        const p = (rel * (1 + KNOCK)) / 2;
        a.vx -= p * nx; a.vz -= p * nz; b.vx += p * nx; b.vz += p * nz;
        if (!i && !this.first) this.first = b.i;
        if (this.knocks.length < 60) this.knocks.push(rel);
      }
      for (const [p, e] of this.edges) {
        const ex = e[0] - p[0];
        const ez = e[1] - p[1];
        let t = ((a.x - p[0]) * ex + (a.z - p[1]) * ez) / (ex * ex + ez * ez);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = a.x - (p[0] + ex * t);
        const dz = a.z - (p[1] + ez * t);
        const q = dx * dx + dz * dz;
        if (q >= R * R || q === 0) continue;
        const d = Math.sqrt(q);
        const nx = dx / d;
        const nz = dz / d;
        a.x += nx * (R - d); a.z += nz * (R - d);
        const v = a.vx * nx + a.vz * nz;
        if (v >= 0) continue;
        a.vx -= v * (1 + BOUNCE) * nx; a.vz -= v * (1 + BOUNCE) * nz;
        // A cushion takes most of the spin.
        const s = a.sx * nx + a.sz * nz;
        a.sx -= s * 1.35 * nx; a.sz -= s * 1.35 * nz;
        if (this.knocks.length < 60) this.knocks.push(v * 0.4);
      }
      for (const [k, o] of this.pockets.entries()) { const dx = a.x - o.x; const dz = a.z - o.z; if (dx * dx + dz * dz < o.r * o.r) { a.in = false; a.pocket = k; a.fell = Math.sqrt(a.vx * a.vx + a.vz * a.vz); a.vx = 0; a.vz = 0; a.sx = 0; a.sz = 0; this.potted.push(a.i); break; } }
      if (a.in && (Math.abs(a.x) > this.wid / 2 + 0.12 || Math.abs(a.z) > this.len / 2 + 0.12)) { a.in = false; a.pocket = 0; a.fell = 0; a.vx = 0; a.vz = 0; this.potted.push(a.i); }
    }
  }

  // Is there a way between two points for a ball, apart from those in `not`?
  clear(x0, z0, x1, z1, not) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const q = dx * dx + dz * dz;
    return this.balls.every((b) => { if (!b.in || not.includes(b)) return true; let t = ((b.x - x0) * dx + (b.z - z0) * dz) / q; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = b.x - x0 - dx * t; const ez = b.z - z0 - dz * t; return ex * ex + ez * ez > 4.05 * R * R; });
  }

  // What the white ball meets first on its way: { ball, x, z } with the place of the white ball at that moment
  aim(dx, dz) {
    const c = this.cue;
    let best = { d: 9 };
    for (const b of this.balls) {
      if (!b.in || b === c) continue;
      const t = (b.x - c.x) * dx + (b.z - c.z) * dz;
      if (t <= 0) continue;
      const e = (b.x - c.x - dx * t) ** 2 + (b.z - c.z - dz * t) ** 2;
      if (e >= 4 * R * R) continue;
      const d = t - Math.sqrt(4 * R * R - e);
      if (d < best.d) best = { d, ball: b };
    }
    for (const [p, e] of this.edges) {
      const ex = e[0] - p[0];
      const ez = e[1] - p[1];
      const l = Math.sqrt(ex * ex + ez * ez);
      let nx = -ez / l;
      let nz = ex / l;
      const side = (c.x - p[0]) * nx + (c.z - p[1]) * nz;
      if (side < 0) { nx = -nx; nz = -nz; }
      const v = dx * nx + dz * nz;
      if (v >= 0) continue;
      const d = (Math.abs(side) - R) / -v;
      const t = ((c.x + dx * d - p[0]) * ex + (c.z + dz * d - p[1]) * ez) / (l * l);
      if (d > 0 && t > -0.02 && t < 1.02 && d < best.d) best = { d };
    }
    best.x = c.x + dx * best.d;
    best.z = c.z + dz * best.d;
    return best;
  }

  // The shots worth trying, best first.
  shots() {
    const c = this.cue;
    const out = [];
    for (const b of this.balls) {
      if (!b.in || b === c) continue;
      for (const [k, o] of this.pockets.entries()) {
        // Aim into the mouth, not at the bottom of the pocket
        const px = o.x * (k > 3 ? 0.985 : 0.975);
        const pz = o.z * 0.985;
        let ux = px - b.x;
        let uz = pz - b.z;
        const far = Math.sqrt(ux * ux + uz * uz);
        ux /= far; uz /= far;
        if (k > 3 && Math.abs(ux) < 0.62) continue; // too slanted for a side pocket
        const gx = b.x - ux * 2 * R;
        const gz = b.z - uz * 2 * R;
        let dx = gx - c.x;
        let dz = gz - c.z;
        const near = Math.sqrt(dx * dx + dz * dz);
        if (near < 1e-4) continue;
        dx /= near; dz /= near;
        const cut = dx * ux + dz * uz;
        if (cut < 0.24) continue;
        if (!this.clear(b.x, b.z, px, pz, [b, c]) || !this.clear(c.x, c.z, gx, gz, [b, c])) continue;
        out.push({ dx, dz, ball: b.i, cut, far, near, ease: (cut * cut) / (0.35 + far * (0.4 + near)) });
      }
    }
    return out.sort((a, b) => b.ease - a.ease);
  }

  save() { return this.balls.map((b) => (b.in ? [b.i, +b.x.toFixed(4), +b.z.toFixed(4)] : [b.i])); }

  load(list) { for (const [i, x, z] of list) { const b = this.balls.find((q) => q.i === i); if (!b) continue; b.in = x !== undefined; if (b.in) { b.x = x; b.z = z; } b.vx = 0; b.vz = 0; b.sx = 0; b.sz = 0; } }

  // Puts the white ball back on the table, as near to a place as the others allow.
  spot(x = 0, z = this.len * 0.25) {
    const c = this.cue;
    const W = this.wid / 2 - R * 1.05;
    const L = this.len / 2 - R * 1.05;
    const free = (a, b) => this.balls.every((q) => q === c || !q.in || (q.x - a) ** 2 + (q.z - b) ** 2 > 4.1 * R * R);
    for (let k = 0; k < 400; k += 1) { const a = k * 2.4; const r = 0.012 * Math.sqrt(k); const px = Math.min(W, Math.max(-W, x + Math.cos(a) * r)); const pz = Math.min(L, Math.max(-L, z + Math.sin(a) * r)); if (free(px, pz)) { Object.assign(c, { x: px, z: pz, vx: 0, vz: 0, sx: 0, sz: 0, in: true }); return; } }
  }
}

// How hard to hit so that the ball just gets there with something to spare.
export const force = (s) => Math.min(6.4, Math.sqrt(2 * ROLL * (s.far + 0.5) + 0.35) / Math.max(0.3, s.cut) * 1.18 + s.near * 0.55);
