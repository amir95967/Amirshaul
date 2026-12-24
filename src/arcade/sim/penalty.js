// A penalty: where the ball crosses the line, how long it takes, and whether the hands of the keeper are there.
export const WIDE = 3.66;
export const TALL = 2.44;
export const SPOT = 11;
export const BALL = 0.11;

// What becomes of a kick aimed at (x, y). hard 0..1; luck −1..1 twice, for the stray that comes with force.
export function kick({ x, y, hard, bend = 0 }, luck = [0, 0]) {
  const wild = 0.12 + Math.max(0, hard - 0.72) * 2.6;
  return { x: x + luck[0] * wild, y: Math.max(BALL, y + luck[1] * wild * 0.62 + Math.max(0, hard - 0.8) * 0.5), time: 0.86 - hard * 0.4, bend };
}

// The ball t seconds after the foot; k is 1 at the goal line and goes on behind it.
export function ballAt(s, t, out = {}) {
  const k = t / s.time;
  const lift = 1.1 * s.time * s.time * 4.9;
  out.k = k;
  out.x = s.x * k + s.bend * Math.sin(Math.min(1, k) * Math.PI) * 1.15;
  out.z = SPOT * (1 - k);
  out.y = Math.max(BALL, BALL + (s.y - BALL) * k + lift * 0.5 * (k - k * k));
  return out;
}

export const inside = (s) => Math.abs(s.x) < WIDE - 0.02 && s.y < TALL - 0.02;
export const post = (s) => !inside(s) && Math.abs(s.x) < WIDE + 0.16 && s.y < TALL + 0.16;

// The keeper's hands: he leaves the middle at `at` (seconds from the kick) towards (x, y).
export const REACH = 0.62; // seconds for a full dive
export function hands(d, t, out = {}) {
  const k = d ? Math.min(1, Math.max(0, (t - d.at) / (REACH * (0.45 + 0.55 * Math.min(1, Math.abs(d.x) / 3))))) : 0;
  const e = 1 - (1 - k) * (1 - k);
  out.k = k;
  out.x = d ? d.x * e : 0;
  out.y = 1.15 + (d ? (d.y - 1.15) * e : 0);
  return out;
}

// Near enough to touch? Also the body in between counts, as far as it is stretched out.
export function saved(s, d) {
  if (!inside(s)) return false;
  const h = hands(d, s.time);
  const near = Math.hypot(h.x - s.x, h.y - s.y);
  if (near < 0.5) return true;
  // The body from the feet to the hands
  const fx = h.x * 0.35;
  const vx = h.x - fx;
  const vy = h.y - 0.35;
  const q = vx * vx + vy * vy || 1;
  const t = Math.min(1, Math.max(0, ((s.x - fx) * vx + (s.y - 0.35) * vy) / q));
  return Math.hypot(fx + vx * t - s.x, 0.35 + vy * t - s.y) < 0.33;
}

// A keeper with a mind: how well he guesses, and how fast he is. past: where the last kicks went
export function guess(s, wise, r, past = []) {
  const last = past.slice(-3);
  const same = last.length > 1 && last.every((v) => Math.sign(v) === Math.sign(last[0])) ? 0.24 : 0;
  const sure = r() < 0.2 + wise * 0.5 + (Math.sign(last.at(-1) || 0) === Math.sign(s.x) ? same : 0);
  const side = Math.abs(s.x) < 0.8 ? 0 : Math.sign(s.x);
  const go = sure ? side : [-1, 0, 1].filter((v) => v !== side)[Math.floor(r() * 2)];
  const err = (0.95 - wise * 0.62) * (r() - 0.5) * 2;
  const x = go === 0 ? (sure ? s.x : (r() - 0.5) * 0.8) : go * Math.min(3.15, sure ? Math.abs(s.x + err) : 1.7 + r() * 1.4);
  return { x, y: Math.min(2.3, Math.max(0.25, sure ? s.y + err * 0.7 : 0.4 + r() * 1.6)), at: 0.16 - wise * 0.13 + r() * 0.08 };
}
