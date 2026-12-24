// The server hall as a grid, who walks in it, and what hunts there.
export const CELL = 2.5;
export const REACH = 1.75; // how near one has to be to repair
export const FIX = 3.4; // seconds for a repair
export const WALK = 2.75;
export const RUN = 4.5;
export const LEVELS = [
  { w: 13, h: 11, fix: 3, seed: 4, loops: 0.34, hunters: 1, roam: 1.25, chase: 2.7, eye: 7, ear: 2.4, hunt: 0.2, par: 130 },
  { w: 15, h: 13, fix: 4, seed: 9, loops: 0.3, hunters: 1, roam: 1.4, chase: 2.95, eye: 8, ear: 2.8, hunt: 0.25, par: 175 },
  { w: 19, h: 13, fix: 4, seed: 15, loops: 0.24, hunters: 1, roam: 1.55, chase: 3.1, eye: 8.5, ear: 3.1, hunt: 0.3, par: 210 },
  { w: 17, h: 15, fix: 5, seed: 22, loops: 0.3, hunters: 1, roam: 1.65, chase: 3.25, eye: 9, ear: 3.4, hunt: 0.34, par: 240, weak: 75 },
  { w: 19, h: 15, fix: 5, seed: 31, loops: 0.36, hunters: 2, roam: 1.35, chase: 3.05, eye: 7.5, ear: 2.6, hunt: 0.15, par: 260 },
  { w: 21, h: 17, fix: 6, seed: 40, loops: 0.36, hunters: 2, roam: 1.5, chase: 3.25, eye: 8.2, ear: 2.9, hunt: 0.2, par: 320, weak: 100 },
];
const dice = (seed) => { let a = (Math.floor(seed) * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Maze {
  constructor(n, seed = LEVELS[n].seed) {
    const o = LEVELS[n];
    const { w, h } = o;
    Object.assign(this, { o, n, w, h });
    const r = dice(seed);
    const g = new Uint8Array(w * h).fill(1);
    this.g = g;
    const at = (i, j) => j * w + i;
    // Passages, dug one after another
    const stack = [[1, 1]];
    g[at(1, 1)] = 0;
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const free = WAYS.filter(([a, b]) => i + a * 2 > 0 && i + a * 2 < w - 1 && j + b * 2 > 0 && j + b * 2 < h - 1 && g[at(i + a * 2, j + b * 2)]);
      if (!free.length) { stack.pop(); continue; }
      const [a, b] = free[Math.floor(r() * free.length)];
      g[at(i + a, j + b)] = 0; g[at(i + a * 2, j + b * 2)] = 0;
      stack.push([i + a * 2, j + b * 2]);
    }
    // Ways round, so that nobody is ever simply trapped
    for (let j = 1; j < h - 1; j += 1) for (let i = 1; i < w - 1; i += 1) if (g[at(i, j)] && (i % 2 !== j % 2) && r() < o.loops) g[at(i, j)] = 0;
    for (let j = 1; j < h - 1; j += 2) for (let i = 1; i < w - 1; i += 2) { const open = WAYS.filter(([a, b]) => !g[at(i + a, j + b)]); if (open.length === 1) { const shut = WAYS.filter(([a, b]) => g[at(i + a, j + b)] && i + a > 0 && i + a < w - 1 && j + b > 0 && j + b < h - 1); if (shut.length && r() < 0.75) { const [a, b] = shut[Math.floor(r() * shut.length)]; g[at(i + a, j + b)] = 0; } } }
    // Two small halls
    for (let q = 0; q < 1 + n / 2; q += 1) { const i = 3 + 2 * Math.floor(r() * ((w - 5) / 2)); const j = 3 + 2 * Math.floor(r() * ((h - 5) / 2)); for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) if (i + a > 0 && i + a < w - 1 && j + b > 0 && j + b < h - 1) g[at(i + a, j + b)] = 0; }
    this.start = [1, 1];
    this.exit = { i: w - 2, j: h - 1, di: 0, dj: -1, cell: at(w - 2, h - 2) };
    g[at(w - 2, h - 2)] = 0;
    // The broken servers: far from the start and from one another, each facing a passage
    const from = this.field(at(1, 1));
    const spots = [];
    for (let j = 1; j < h - 1; j += 1) for (let i = 1; i < w - 1; i += 1) if (g[at(i, j)]) for (const [a, b] of WAYS) if (!g[at(i + a, j + b)] && from[at(i + a, j + b)] < 999) spots.push({ i, j, di: a, dj: b, cell: at(i + a, j + b) });
    this.servers = [];
    const fields = [from, this.field(this.exit.cell).map((v) => v + 3)];
    while (this.servers.length < o.fix && spots.length) {
      let best = -1;
      let pick = null;
      for (const s of spots) { if (this.servers.some((q) => q.cell === s.cell || (q.i === s.i && q.j === s.j))) continue; const d = Math.min(...fields.map((f) => f[s.cell])) + r() * 3; if (d > best) { best = d; pick = s; } }
      if (!pick) break;
      this.servers.push({ ...pick, k: this.servers.length });
      fields.push(this.field(pick.cell));
    }
    this.cells = [];
    for (let k = 0; k < g.length; k += 1) if (!g[k] && from[k] < 999) this.cells.push(k);
    // Fresh batteries where the lamp is weak
    this.power = [];
    if (o.weak) while (this.power.length < 5) { const c = this.cells[Math.floor(r() * this.cells.length)]; if (from[c] > 4 && !this.power.includes(c)) this.power.push(c); }
  }

  x(i) { return (i - this.w / 2 + 0.5) * CELL; }

  z(j) { return (j - this.h / 2 + 0.5) * CELL; }

  i(x) { return Math.min(this.w - 1, Math.max(0, Math.floor(x / CELL + this.w / 2))); }

  j(z) { return Math.min(this.h - 1, Math.max(0, Math.floor(z / CELL + this.h / 2))); }

  cell(x, z) { return this.j(z) * this.w + this.i(x); }

  mid(c) { return [this.x(c % this.w), this.z(Math.floor(c / this.w))]; }

  // Steps from every cell to this one
  field(c) {
    const f = new Int16Array(this.g.length).fill(999);
    const q = [c];
    f[c] = 0;
    for (let a = 0; a < q.length; a += 1) { const k = q[a]; const i = k % this.w; for (const [x, y] of WAYS) { const m = k + x + y * this.w; if ((x && (i + x < 0 || i + x >= this.w)) || m < 0 || m >= this.g.length || this.g[m] || f[m] < 999) continue; f[m] = f[k] + 1; q.push(m); } }
    return f;
  }

  // Nothing solid between two points
  sees(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 0.3);
    for (let k = 1; k < n; k += 1) if (this.g[this.cell(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)]) return false;
    return true;
  }

  // Moves something round through the passages; it slides along the racks.
  slide(p, dx, dz, r) {
    p.x += dx;
    p.z += dz;
    for (let pass = 0; pass < 2; pass += 1) {
      const i0 = this.i(p.x);
      const j0 = this.j(p.z);
      for (let j = j0 - 1; j <= j0 + 1; j += 1) for (let i = i0 - 1; i <= i0 + 1; i += 1) {
        if (i >= 0 && j >= 0 && i < this.w && j < this.h && !this.g[j * this.w + i]) continue;
        const cx = this.x(i);
        const cz = this.z(j);
        const nx = Math.max(cx - CELL / 2, Math.min(cx + CELL / 2, p.x));
        const nz = Math.max(cz - CELL / 2, Math.min(cz + CELL / 2, p.z));
        const ex = p.x - nx;
        const ez = p.z - nz;
        const d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-4) { p.x = nx + (ex / d) * r; p.z = nz + (ez / d) * r; } else { const [mx, mz] = this.mid(this.near(p.x, p.z)); p.x += (mx - p.x) * 0.2; p.z += (mz - p.z) * 0.2; }
      }
    }
  }

  near(x, z) { let best = this.cells[0]; let d = 1e9; for (const c of this.cells) { const [a, b] = this.mid(c); const e = (a - x) ** 2 + (b - z) ** 2; if (e < d) { d = e; best = c; } } return best; }
}

export class Hunter {
  constructor(maze, k, r = Math.random) {
    this.m = maze;
    this.r = r;
    const far = maze.field(maze.start[1] * maze.w + maze.start[0]);
    const list = maze.cells.filter((c) => far[c] > (k ? 9 : 11));
    const c = (list.length ? list : maze.cells)[Math.floor(r() * (list.length || maze.cells.length))];
    [this.x, this.z] = maze.mid(c);
    Object.assign(this, { mode: 'roam', yaw: 0, t: 0, lost: 0, to: null, want: c, think: 0 });
  }

  aim(c) { if (this.want === c && this.to) return; this.want = c; this.to = this.m.field(c); }

  // prey: [{ x, z, lit, noise, down }]; returns the one it touches, or −1
  step(dt, prey) {
    const { m } = this;
    const { o } = m;
    this.t += dt;
    this.think -= dt;
    const seen = (p) => { const d = Math.hypot(p.x - this.x, p.z - this.z); if (p.down || d > o.eye * (p.lit ? 1.25 : 0.7)) return false; const a = Math.atan2(p.x - this.x, p.z - this.z); let e = Math.abs(a - this.yaw) % (Math.PI * 2); if (e > Math.PI) e = Math.PI * 2 - e; return (e < 1.9 || d < 3) && m.sees(this.x, this.z, p.x, p.z); };
    if (this.think <= 0) {
      this.think = 0.22;
      let best = -1;
      let near = 1e9;
      prey.forEach((p, i) => { const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < near && seen(p)) { near = d; best = i; } });
      if (this.mode !== 'away' && best >= 0) { this.mode = 'chase'; this.who = best; this.lost = 0; } else if (this.mode === 'chase') {
        this.lost += 0.22;
        if (this.lost > 2.4) { this.mode = 'hear'; this.calm = this.t + 5; }
      }
      if (this.mode === 'chase') { const p = prey[this.who]; if (!p || p.down) this.mode = 'roam'; else this.aim(m.near(p.x, p.z)); } else if (this.mode !== 'away') {
        // Steps and tools carry through the hall.
        prey.forEach((p) => { if (!p.down && p.noise > 0 && Math.hypot(p.x - this.x, p.z - this.z) < o.ear * p.noise && this.r() < 0.5) { this.mode = 'hear'; this.calm = this.t + 7; this.aim(m.near(p.x, p.z)); } });
        if (this.mode === 'hear' && this.t > this.calm) this.mode = 'roam';
      } else if (this.t > this.calm) this.mode = 'roam';
      if ((this.mode === 'roam' || this.mode === 'hear') && (!this.to || this.to[m.near(this.x, this.z)] < 1)) {
        // Mostly towards where people are, without knowing just where
        const alive = prey.filter((p) => !p.down);
        const p = alive[Math.floor(this.r() * alive.length)];
        const list = p && this.r() < o.hunt ? m.cells.filter((c) => { const [x, z] = m.mid(c); return Math.hypot(x - p.x, z - p.z) < 14; }) : m.cells;
        this.aim(list[Math.floor(this.r() * list.length)]);
      }
    }
    const speed = { roam: o.roam, hear: o.roam * 1.35, chase: o.chase, away: o.chase * 1.1 }[this.mode];
    const p = this.mode === 'chase' && prey[this.who];
    let gx;
    let gz;
    if (p && m.sees(this.x, this.z, p.x, p.z)) { gx = p.x; gz = p.z; } else {
      const c = m.near(this.x, this.z);
      let next = c;
      if (this.to) for (const q of [1, -1, m.w, -m.w]) if (this.to[c + q] < this.to[next] && !m.g[c + q]) next = c + q;
      [gx, gz] = m.mid(next);
      if (next === c && p) { gx = p.x; gz = p.z; }
    }
    const d = Math.hypot(gx - this.x, gz - this.z);
    if (d > 0.05) {
      const a = Math.atan2(gx - this.x, gz - this.z);
      let e = (a - this.yaw) % (Math.PI * 2);
      if (e > Math.PI) e -= Math.PI * 2;
      if (e < -Math.PI) e += Math.PI * 2;
      this.yaw += Math.max(-5 * dt, Math.min(5 * dt, e));
      const v = Math.min(d, speed * dt * Math.max(0.35, Math.cos(Math.min(1.5, Math.abs(e)))));
      m.slide(this, ((gx - this.x) / d) * v, ((gz - this.z) / d) * v, 0.55);
    }
    if (this.mode === 'away') return -1;
    return prey.findIndex((q) => !q.down && Math.hypot(q.x - this.x, q.z - this.z) < 1.05 && m.sees(this.x, this.z, q.x, q.z));
  }

  // Leaves for a while after having caught somebody.
  leave() { const { m } = this; const f = m.field(m.near(this.x, this.z)); const far = [...m.cells].sort((a, b) => f[b] - f[a]).slice(0, 8); this.mode = 'away'; this.calm = this.t + 9; this.aim(far[Math.floor(this.r() * far.length)]); }
}
