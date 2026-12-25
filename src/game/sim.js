// The rules of the run: moving, jumping, sliding, turning corners, getting caught.
import { CHAPTERS, along, stageOf } from './story.js';
import { LANE, HALF, Track } from './track.js';

const EARTH = { g: 40, j: 12.2, slide: 0.66 };
const CHASE = 7.5; // seconds the cables stay close after a stumble
export const AI_TIME = 6.5;
export const HELP_TIME = 9; // the magnet and the double coins
// The rules move in equal steps, so the same moves always give the same run, here and on the server.
export const STEP = 1 / 120;
export const FINISH = 2500; // for getting all the way
export const STAGE = 1000; // for every door on the way
const MOVES = ['left', 'right', 'jump', 'slide'];
export const moveOf = (i) => MOVES[i];

export class Run {
  constructor({ emit = () => {}, ...opts } = {}) {
    this.emit = emit;
    this.track = new Track(opts);
    this.endless = !!opts.endless;
    this.segs = [];
    this.dead = [];
    this.more();
    this.i = 0;
    this.d = opts.start ?? 2;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.lane = 0;
    this.slide = 0;
    this.wantTurn = 0;
    this.buffer = null;
    this.speed = 0;
    this.near = 0;
    this.hurt = 0;
    this.ai = 0;
    this.magnet = 0;
    this.double = 0;
    this.shield = false;
    this.left = null; // the lane just left, and when
    this.chain = 0; // close shaves in a row
    this.jet = false;
    this.extra = 0; // points from double coins
    this.doors = 0;
    this.time = 0;
    this.dist = 0;
    this.coins = 0;
    this.skills = [];
    this.ci = this.seg.ci;
    this.state = 'run';
    this.combo = 0;
    this.vx = 0;
    // Every move with the step it was made in: enough to play the run again.
    this.n = 0;
    this.log = [];
    const c = opts.carry;
    this.falls = c?.falls || 0;
    this.lost = c?.lost || 0; // what getting up has cost so far
    if (c) { this.coins = c.coins; this.skills = [...c.skills]; this.dist = c.dist; this.time = c.time; this.extra = c.extra; this.doors = c.doors; }
  }

  // Back on the feet where he fell, with everything gathered so far. It costs nothing.
  again() {
    const { seg } = this;
    const { coins, skills, dist, extra, doors, time, falls, lost } = this;
    return {
      from: seg.ci, piece: seg.piece, start: Math.round(Math.max(2, Math.min(this.d - 4, seg.len - 40))),
      carry: { coins, skills: [...skills], dist, extra, doors, time, falls: falls + 1, lost },
    };
  }

  // Only to look on: brings the piece of road with this number under the camera. False when it is already behind.
  follow(id) {
    while (this.seg.id < id) { if (!this.segs[this.i + 1]) return false; this.advance(); }
    while (this.seg.id > id) { if (!this.i) return false; this.i -= 1; }
    return true;
  }

  get phys() { return CHAPTERS[this.seg.ci].phys || EARTH; }

  get stage() { return stageOf(this.seg.ci); }

  get seg() { return this.segs[this.i]; }

  more() {
    while (this.segs.length - (this.i ?? 0) < 4) {
      const s = this.track.next();
      if (!s) break;
      this.segs.push(s);
      this.emit('segment', s);
    }
  }

  get turnZone() {
    const s = this.seg;
    return s.turn && this.d > s.len - Math.max(13, this.speed * 0.95);
  }

  input(what) {
    if (this.state !== 'run') return;
    this.log.push(this.n, MOVES.indexOf(what));
    if (what === 'left' || what === 'right') {
      const dir = what === 'left' ? -1 : 1;
      if (this.turnZone && dir === this.seg.turn) { this.wantTurn = dir; return; }
      const to = Math.max(-1, Math.min(1, this.lane + dir));
      if (to !== this.lane) { this.left = { lane: this.lane, n: this.n }; this.lane = to; this.emit('lane', dir); }
    } else if (what === 'jump') {
      if (this.y <= 0) this.jump(); else if (this.phys.jet && !this.jet) { this.jet = true; this.vy = this.phys.j * 0.82; this.emit('jet'); } else if (this.vy < 0) this.buffer = { what, t: 0.18 };
    } else if (what === 'slide') {
      if (this.y > 0) { this.vy = Math.min(this.vy, -17); this.buffer = { what, t: 0.4 }; } else this.duck();
    }
  }

  jump() { this.vy = this.phys.j; this.y = 0.001; this.slide = 0; this.emit('jump'); }

  duck() { this.slide = this.phys.slide; this.emit('slide'); }

  turn() {
    const s = this.seg;
    const over = this.d - s.len;
    const x = this.x;
    this.d = s.turn === -1 ? -x : x;
    this.x = s.turn === -1 ? over : -over;
    this.lane = Math.max(-1, Math.min(1, Math.round(this.x / LANE)));
    this.wantTurn = 0;
    this.advance('turn', s.turn);
  }

  advance(what, x) {
    this.i += 1;
    if (what) this.emit(what, x);
    if (this.i > 2) { const old = this.segs.shift(); this.i -= 1; this.emit('drop', old); }
    this.more();
  }

  // Through the door into the next world.
  warp() {
    this.d -= this.seg.len;
    this.doors += 1;
    this.near = 0;
    this.advance('portal', this.doors);
  }

  hit(o) {
    if (this.ai > 0) { o.gone = true; this.emit('smash', o); return; }
    if (this.hurt > 0) return;
    if (this.shield) { this.shield = false; o.gone = true; this.hurt = 0.5; this.emit('blocked', o); return; }
    o.gone = true;
    this.combo = 0;
    if (this.near > 0) { this.end('caught', o); return; }
    this.near = CHASE;
    this.hurt = 1.1;
    this.speed *= 0.62;
    this.chain = 0;
    this.emit('stumble', o);
  }

  end(why, o) { this.state = why; this.emit(why, o); }

  // Only in a race with friends: up again right there. The road just ahead is cleared, and for two seconds nothing hurts.
  rise() {
    const s = this.seg;
    let { d } = this;
    if (this.state === 'wall') d = s.len - 19;
    for (const g of s.gaps) if (d > g.d0 - 9 && d < g.d1 + 1.5) d = g.d1 + 1.5;
    d = Math.max(0.5, d);
    // What he has run already is not counted twice.
    this.back = Math.max(0, this.d - d);
    this.dist += Math.max(0, d - this.d);
    this.d = d;
    for (const o of s.obstacles) if (!o.gone && o.d > d - 2 && o.d < d + 15) { o.gone = true; this.emit('clear', o); }
    this.lane = Math.max(-1, Math.min(1, Math.round(this.x / LANE)));
    this.x = this.lane * LANE;
    Object.assign(this, { y: 0, vy: 0, slide: 0, buffer: null, wantTurn: 0, near: 0, hurt: 2.2, speed: 6, jet: false, chain: 0, left: null, state: 'run' });
  }

  step(dt) {
    if (this.state !== 'run') return;
    const s = this.seg;
    this.n += 1;
    this.time += dt;

    const top = s.speed * (this.ai > 0 ? 1.3 : 1);
    this.speed += (top - this.speed) * Math.min(1, dt * (this.speed < top ? 1.5 : 2.5));
    const move = this.speed * dt;
    this.d += move;
    if (this.back > 0) this.back -= move; else this.dist += move;

    const tx = this.lane * LANE;
    const dx = tx - this.x;
    const side = Math.sign(dx) * Math.min(Math.abs(dx), dt * (13 + Math.abs(dx) * 5));
    this.x += side;
    this.vx = side / dt;

    if (this.y > 0 || this.vy > 0) {
      this.vy -= this.phys.g * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.jet = false;
        this.emit('land');
        if (this.buffer) { const w = this.buffer.what; this.buffer = null; if (w === 'jump') this.jump(); else this.duck(); }
      }
    }
    if (this.buffer) { this.buffer.t -= dt; if (this.buffer.t <= 0) this.buffer = null; }
    this.slide = Math.max(0, this.slide - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.near = Math.max(0, this.near - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    this.double = Math.max(0, this.double - dt);
    if (this.ai > 0) { this.ai = Math.max(0, this.ai - dt); if (this.ai === 0) { this.hurt = 1; this.emit('aiEnd'); } }

    // Obstacles
    for (const o of s.obstacles) {
      if (o.gone) continue;
      // Out of its way at the last moment: worth something.
      if (!o.past && this.d > o.d) {
        o.past = true;
        if (this.left && this.n - this.left.n < 66 && o.lanes.includes(this.left.lane) && !o.lanes.includes(this.lane) && this.ai <= 0 && this.hurt <= 0) {
          this.chain = Math.min(5, this.chain + 1);
          this.extra += 25 * this.chain;
          this.close = (this.close || 0) + 1;
          this.emit('close', this.chain);
        }
      }
      const reach = o.type === 'B' ? 1 : 0.62;
      if (Math.abs(this.d - o.d) > reach) continue;
      if (!o.wide && Math.abs(this.x - o.x) > 1.2) continue;
      if (o.type === 'L' && this.y > 0.62) continue;
      if (o.type === 'H' && this.slide > 0 && this.y < 0.5) continue;
      this.hit(o);
      if (this.state !== 'run') return;
    }
    for (const g of s.gaps) {
      if (this.d > g.d0 + 0.35 && this.d < g.d1 - 0.45 && this.y <= 0.02) {
        if (this.ai > 0) this.jump(); else { this.end('fell'); return; }
      }
    }

    // Pickups
    const free = this.ai > 0 || this.magnet > 0;
    const pull = free ? 6 : 1.15;
    for (const c of s.coins) {
      if (c.gone || c.d < this.d - 1.5 || c.d > this.d + pull) continue;
      if (!free && (Math.abs(c.x - this.x) > 1.15 || Math.abs(c.y - (this.y + (this.slide > 0 ? 0.5 : 0.9))) > 1.35)) continue;
      c.gone = true;
      this.coins += 1;
      if (this.double > 0) this.extra += 10;
      this.combo += 1;
      this.emit('coin', c);
    }
    for (const it of s.items) {
      if (it.gone || Math.abs(it.d - this.d) > 1.2) continue;
      if (this.ai <= 0 && Math.abs(it.x - this.x) > 1.5) continue;
      it.gone = true;
      if (it.kind === 'ai') { this.ai = AI_TIME; this.near = 0; } else if (it.kind === 'shield') this.shield = true; else if (it.kind === 'magnet') this.magnet = HELP_TIME; else if (it.kind === 'double') this.double = HELP_TIME; else if (!this.skills.includes(it.text)) this.skills.push(it.text);
      this.emit(it.kind, it);
    }

    // Corners
    if (s.turn) {
      if (this.ai > 0 && this.d > s.len - 6) this.wantTurn = s.turn;
      if (this.wantTurn && this.d >= s.len - s.turn * this.x) this.turn();
      else if (this.d > s.len + HALF - 0.5) { this.end('wall'); return; }
    } else if (s.last && this.d > s.len - 2) { this.end('win'); return; } else if (s.portal && this.d >= s.len) this.warp();

    if (this.seg.ci !== this.ci && this.d > 14) { this.ci = this.seg.ci; this.emit('chapter', this.ci); }
  }

  get score() { return Math.max(0, Math.round(this.dist) + this.coins * 10 + this.skills.length * 200 + this.extra + this.doors * STAGE + (this.state === 'win' ? FINISH : 0) - this.lost); }

  // 0 to 4: how far along the whole road.
  get progress() { return along(this.seg.ci, this.seg.piece, this.d); }
}

// Plays by looking at the same road the player sees. `slip` is how often it misses a move.
export function autopilot(run, { slip = 0, rand = Math.random } = {}) {
  const s = run.seg;
  if (s.turn && run.d > s.len - 7 && !run.wantTurn) { run.input(s.turn === -1 ? 'left' : 'right'); return; }
  const p = s.path.find((q) => q.d > run.d + 0.8);
  if (!p) return;
  p.slip ??= rand() < slip;
  if (p.slip) return;
  const far = p.d - run.d;
  if (run.lane !== p.lane && far < run.speed * 0.95 && !run.turnZone) run.input(p.lane < run.lane ? 'left' : 'right');
  if (p.did) return;
  if ((p.act === 'L' || p.act === 'G') && far < run.speed * 0.27) { p.did = true; run.input('jump'); }
  if (p.act === 'H' && far < run.speed * 0.2 + 0.6) { p.did = true; run.input('slide'); }
}
