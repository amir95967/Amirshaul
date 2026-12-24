// A basketball, a ring, a board and the wind.
export const BALL = 0.121;
export const RING = 0.2286;
export const HIGH = 3.05;
export const STEP = 1 / 240;
const G = 9.81;
const BOARD = { w: 0.915, lo: 2.9, hi: 3.97, z: -0.38 }; // half its width, its edges, and how far behind the middle of the ring

// The ring is at { x, z: 0 }; whoever throws stands at +z.
export class Flight {
  constructor(p, v, hoop) { Object.assign(this, { x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], hoop, t: 0, in: false, over: false, hits: [], spin: 0, rim: 0 }); }

  step(wind = 0) {
    const h = STEP;
    this.t += h;
    const y0 = this.y;
    this.vy -= G * h;
    if (this.y > 0.5) this.vx += wind * h;
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    const { x: hx, vx: hv = 0 } = this.hoop;
    const dx = this.x - hx;
    // The ring
    const q = Math.sqrt(dx * dx + this.z * this.z);
    if (Math.abs(this.y - HIGH) < 0.16 && q > 1e-6) {
      const rx = dx * (1 - RING / q);
      const rz = this.z * (1 - RING / q);
      const ry = this.y - HIGH;
      const d = Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (d < BALL + 0.009) this.bounce(rx / d, ry / d, rz / d, BALL + 0.009 - d, 0.52, hv, 'rim');
    }
    // The board
    const near = this.z - BOARD.z;
    if (Math.abs(near) < BALL + 0.03 && Math.abs(dx) < BOARD.w + BALL && this.y > BOARD.lo - BALL && this.y < BOARD.hi + BALL) {
      const px = Math.max(-BOARD.w, Math.min(BOARD.w, dx));
      const py = Math.max(BOARD.lo, Math.min(BOARD.hi, this.y));
      const pz = Math.max(BOARD.z - 0.02, Math.min(BOARD.z + 0.02, this.z));
      const ex = dx - px;
      const ey = this.y - py;
      const ez = this.z - pz;
      const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (d < BALL && d > 1e-6) this.bounce(ex / d, ey / d, ez / d, BALL - d, 0.66, hv, 'board');
    }
    // Down through the middle
    if (!this.in && y0 >= HIGH && this.y < HIGH && q < RING - 0.02 && this.vy < 0) { this.in = true; this.clean = !this.rim; this.hits.push(['net', 1]); }
    if (this.in && this.y > HIGH - 0.46 && this.y < HIGH) { this.vx += (hv - this.vx) * 9 * h; this.vz -= this.vz * 9 * h; this.vy *= 1 - 2.6 * h; }
    if (this.y < BALL && this.vy < 0) { this.y = BALL; if (this.vy < -0.6) this.hits.push(['floor', -this.vy]); this.vy *= -0.72; this.vx *= 0.86; this.vz *= 0.86; this.over = this.over || !this.in; }
    if (this.y < HIGH - 0.7 && this.vy < 0 && !this.in) this.over = true;
    if (this.t > 6) this.gone = true;
  }

  bounce(nx, ny, nz, over, e, wx, what) {
    this.x += nx * over; this.y += ny * over; this.z += nz * over;
    const v = (this.vx - wx) * nx + this.vy * ny + this.vz * nz;
    if (v >= 0) return;
    this.vx -= v * (1 + e) * nx; this.vy -= v * (1 + e) * ny; this.vz -= v * (1 + e) * nz;
    if (what === 'rim') this.rim += 1;
    if (v < -0.5) this.hits.push([what, -v]);
  }
}

// The throw that would drop straight in. from: where the ball leaves the hand; aim: the ring's place
export function perfect(from, aim, up = 52) {
  const dx = aim - from[0];
  const dz = -from[2];
  const d = Math.sqrt(dx * dx + dz * dz);
  const dy = HIGH + 0.02 - from[1];
  const a = (up * Math.PI) / 180;
  const c = Math.cos(a);
  const v = Math.sqrt((G * d * d) / (2 * c * c * (d * Math.tan(a) - dy)));
  return { v, up: a, turn: Math.atan2(dx, dz), time: d / (v * c), d };
}
