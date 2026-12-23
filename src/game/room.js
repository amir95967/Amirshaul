// A private room for 2 to 4 friends. The phones talk to each other directly; whoever opened the room keeps order.
import { cleanName } from './names.js';

const PREFIX = 'amirshaul-race-';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no letters that look alike
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => ABC[n % ABC.length]).join('');
export const readCode = (v) => { const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === 6 ? s : ''; };

const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
// Where a runner is: piece of road, distance, sideways, height, sliding, state, how far in the story, speed.
const STATES = ['run', 'caught', 'fell', 'wall', 'win'];
export const pack = (r) => [r.seg.id, +r.d.toFixed(2), +r.x.toFixed(2), +r.y.toFixed(2), r.slide > 0 ? 1 : 0, STATES.indexOf(r.state), +r.progress.toFixed(3), +r.speed.toFixed(1), Math.max(-1, Math.min(1, Math.round(r.vy / 8)))];
export const unpack = (a) => (Array.isArray(a) && a.length === 9 ? { seg: Math.round(num(a[0], 0, 400)), d: num(a[1], -10, 400), x: num(a[2], -4, 4), y: num(a[3], 0, 4), slide: a[4] === 1, state: STATES[num(Math.round(a[5]), 0, 4)], progress: num(a[6], 0, 5), speed: num(a[7], 0, 40), vy: num(a[8], -1, 1) * 8 } : null);

const LOCAL = import.meta.env.DEV && new URLSearchParams(location.search).get('peer');
const options = LOCAL ? { host: LOCAL.split(':')[0], port: Number(LOCAL.split(':')[1]), path: '/', secure: false } : {};

export class Room {
  // on: { players, go, moves, table, closed }
  constructor(on) { this.on = on; this.links = new Map(); this.players = []; this.me = 0; this.size = 4; this.host = false; this.table = []; this.open = true; }

  async peer(id) {
    const { Peer } = await import('peerjs');
    return new Promise((ok, no) => {
      const p = id ? new Peer(id, { debug: 0, ...options }) : new Peer({ debug: 0, ...options });
      const wait = setTimeout(() => { p.destroy(); no(new Error('slow')); }, 15000);
      p.on('open', () => { clearTimeout(wait); ok(p); });
      p.on('error', (e) => { clearTimeout(wait); this.trouble?.(e); no(e); });
    });
  }

  async create(name, size) {
    this.host = true;
    this.size = size;
    for (let go = 0; !this.p; go += 1) {
      this.code = newCode();
      try { this.p = await this.peer(PREFIX + this.code); } catch (e) { if (e.type !== 'unavailable-id' || go > 3) throw e; }
    }
    this.players = [{ i: 0, name, wins: 0 }];
    this.p.on('connection', (c) => this.guest(c));
    // The meeting point may drop the line; those already inside are not affected.
    this.p.on('disconnected', () => { if (this.open) setTimeout(() => { try { this.p.reconnect(); } catch { /* closed */ } }, 1500); });
    this.on.players(this);
    return this.code;
  }

  guest(c) {
    let i = 0;
    const late = setTimeout(() => { if (!i) c.close(); }, 9000);
    let count = 0;
    let second = 0;
    c.on('data', (m) => {
      // A runner sends about ten messages a second; a flood is cut off.
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) { second = now; count = 0; }
      count += 1;
      if (count > 40 || !m || typeof m !== 'object') return;
      if (m.t === 'hi' && !i) {
        const free = [1, 2, 3].find((n) => n < this.size && !this.players.some((p) => p.i === n));
        if (!free || this.running) { c.send({ t: 'no', why: this.running ? 'running' : 'full' }); setTimeout(() => c.close(), 400); return; }
        clearTimeout(late);
        i = free;
        this.links.set(i, c);
        this.players.push({ i, name: this.unique(cleanName(m.name) || `אורח ${i}`), wins: 0 });
        this.tell();
      } else if (i && m.t === 'at') {
        const s = unpack(m.s);
        if (s) { this.spots[i] = m.s; this.on.moves({ [i]: s }); }
      } else if (i && m.t === 'end') this.finish(i, m.time);
    });
    const gone = () => {
      clearTimeout(late);
      if (!i || this.links.get(i) !== c) return;
      this.links.delete(i);
      this.players = this.players.filter((p) => p.i !== i);
      delete this.spots[i];
      this.tell();
      if (this.running) this.settle();
    };
    c.on('close', gone);
    c.on('error', gone);
    c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  }

  spots = {};

  unique(name) { let n = name; for (let k = 2; this.players.some((p) => p.name === n); k += 1) n = `${name.slice(0, 11)} ${k}`; return n; }

  send(m) { for (const c of this.links.values()) if (c.open) c.send(m); }

  tell() {
    for (const [i, c] of this.links) if (c.open) c.send({ t: 'room', size: this.size, you: i, players: this.players });
    this.on.players(this);
  }

  async join(name, code) {
    this.code = code;
    this.p = await this.peer();
    return new Promise((ok, no) => {
      const c = this.p.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      let inside = false;
      const fail = (why) => { clearTimeout(wait); if (!inside) { this.close(); no(new Error(why)); } };
      const wait = setTimeout(() => fail('slow'), 15000);
      this.trouble = (e) => fail(e.type === 'peer-unavailable' ? 'none' : 'net');
      c.on('open', () => c.send({ t: 'hi', name }));
      c.on('data', (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'no') fail(m.why === 'running' ? 'running' : 'full');
        else if (m.t === 'room' && Array.isArray(m.players)) {
          this.me = num(m.you, 1, 3);
          this.size = num(m.size, 2, 4);
          this.players = m.players.slice(0, 4).map((p) => ({ i: num(p?.i, 0, 3), name: cleanName(p?.name) || 'שחקן', wins: num(p?.wins, 0, 999) }));
          if (!inside) { inside = true; clearTimeout(wait); ok(code); }
          this.on.players(this);
        } else if (m.t === 'go') this.begin(num(Math.round(m.seed), 0, 1e9));
        else if (m.t === 'all' && m.p && typeof m.p === 'object') {
          const out = {};
          for (const k of [0, 1, 2, 3]) if (k !== this.me) { const s = unpack(m.p[k]); if (s) out[k] = s; }
          this.on.moves(out);
        } else if (m.t === 'table' && Array.isArray(m.rows)) { this.table = this.rows(m.rows); this.done = !!m.done; if (this.done) this.running = false; this.on.table(this); }
      });
      const over = () => { if (inside && this.open) { this.close(); this.on.closed(); } else fail('net'); };
      c.on('close', over);
      c.on('error', over);
      c.on('iceStateChanged', (s) => { if (s === 'failed') over(); });
      this.links.set(0, c);
    });
  }

  rows(list) { return list.slice(0, 4).map((r) => ({ i: num(r?.i, 0, 3), time: Number.isFinite(r?.time) ? num(r.time, 0, 3600) : null })); }

  /* ---- the race itself ---- */
  start() {
    if (!this.host || this.players.length < 2 || this.running) return;
    const seed = Math.floor(Math.random() * 1e9);
    this.send({ t: 'go', seed });
    this.begin(seed);
  }

  begin(seed) { this.running = true; this.done = false; this.table = []; this.spots = {}; clearTimeout(this.last); this.on.go(seed); }

  // Ten times a second: where I am, and from the one who opened the room, where everybody is.
  at(run) {
    if (this.host) { this.spots[0] = pack(run); this.send({ t: 'all', p: this.spots }); } else this.send({ t: 'at', s: pack(run) });
  }

  end(time) { if (this.host) this.finish(0, time); else this.send({ t: 'end', time }); }

  finish(i, time) {
    if (!this.running || this.table.some((r) => r.i === i) || !Number.isFinite(time)) return;
    this.table.push({ i, time: num(time, 60, 3600) });
    this.table.sort((a, b) => a.time - b.time);
    // The others get a little more time, and then the race is over.
    if (this.table.length === 1) this.last = setTimeout(() => this.settle(true), 60000);
    this.settle();
  }

  settle(force) {
    if (!this.running || !this.table.length) return;
    const out = this.players.filter((p) => !this.table.some((r) => r.i === p.i));
    if (force || !out.length || this.players.length < 2) {
      clearTimeout(this.last);
      this.running = false;
      this.done = true;
      const first = this.players.find((p) => p.i === this.table[0]?.i);
      if (first) first.wins += 1;
      for (const p of out) this.table.push({ i: p.i, time: null });
      this.tell();
    }
    this.send({ t: 'table', rows: this.table, done: this.done });
    this.on.table(this);
  }

  close() { this.open = false; clearTimeout(this.last); try { this.p?.destroy(); } catch { /* already gone */ } }
}
