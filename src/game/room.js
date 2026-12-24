// A private room for 2 to 4 friends. Nobody owns it: everyone says who they are and what they do,
// and everyone works out the same list, the same start and the same table from that.
import { Bus } from './bus.js';
import { cleanName } from './names.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no letters that look alike
// The first digit of the code is how many may play.
export const newCode = (size) => size + Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => ABC[n % ABC.length]).join('');
export const readCode = (v) => { const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[234][A-Z0-9]{5}$/.test(s) ? s : ''; };

const HERE = 4500; // heard from in this time: looking at the game now
const KNOWN = 150000; // heard from in this time: still counts as being in the room
export const SAYS = ['יאללה!', 'כל הכבוד', 'חחחח', 'תיזהרו'];
const GAME = 2; // the rules of the road; a page opened long ago has another number
const LOST = 14000; // silent for this long in a race: out of it
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const STATES = ['run', 'caught', 'fell', 'wall', 'win'];
// Where a runner is: piece of road, distance, sideways, height, sliding, state, how far in the story, speed.
const pack = (r) => [r.seg.id, +r.d.toFixed(2), +r.x.toFixed(2), +r.y.toFixed(2), r.slide > 0 ? 1 : 0, STATES.indexOf(r.state), +r.progress.toFixed(3), +r.speed.toFixed(1), Math.max(-1, Math.min(1, Math.round(r.vy / 8)))];
const unpack = (a) => (Array.isArray(a) && a.length === 9 ? { seg: Math.round(num(a[0], 0, 400)), d: num(a[1], -10, 400), x: num(a[2], -4, 4), y: num(a[3], 0, 4), slide: a[4] === 1, state: STATES[num(Math.round(a[5]), 0, 4)], progress: num(a[6], 0, 5), speed: num(a[7], 0, 40), vy: num(a[8], -1, 1) * 8 } : null);

export class Room {
  // on: { change, go(seed, wait), moves, closed(why), says(who, what) }
  constructor(on) { this.on = on; this.folk = new Map(); this.round = 0; this.race = null; this.wins = 0; this.open = true; }

  // me: what this browser tab already was in the room, if it had to load again
  async enter(name, code, me = {}) {
    this.code = code;
    this.size = Number(code[0]);
    this.name = name;
    this.since = me.since || Date.now();
    this.wins = me.wins || 0;
    this.bus = new Bus(code, me.id, (k, from, note, age) => this.hear(k, from, note, age), (up) => { this.up = up; if (up) this.hello(); this.on.change(); });
    this.id = this.bus.id;
    await this.bus.open();
    await new Promise((ok, no) => {
      const t = performance.now();
      const look = setInterval(() => {
        if (this.up) { clearInterval(look); ok(); } else if (!this.open || performance.now() - t > 14000) { clearInterval(look); no(new Error('net')); }
      }, 100);
    });
    this.hello();
    this.said = 0;
    this.beat = setInterval(() => this.pulse(), 1000);
    this.wakeUp = () => { if (!document.hidden) { this.bus.wake(); this.pulse(); } };
    document.addEventListener('visibilitychange', this.wakeUp);
    // A moment to hear who is already inside.
    await new Promise((ok) => { setTimeout(ok, 1600); });
    if (this.place() >= this.size) throw new Error('full');
  }

  hello() { this.bus.say('h', { v: GAME, n: this.name, s: this.since, w: this.wins, r: this.round, p: this.racing ? 1 : 0, e: this.race?.ends[this.id] ?? null }); }

  hear(kind, from, note, age = 0) {
    const now = Date.now() - age * 1000;
    if (kind === 'b') { const p = this.folk.get(from); if (p) { p.gone = true; p.at = 0; } this.settle(); this.on.change(); return; }
    if (kind === 'h') {
      const old = this.folk.get(from);
      if (!old && this.folk.size > 12) return;
      const p = { name: cleanName(note.n) || 'שחקן', since: num(note.s, 0, 9e15), wins: num(note.w, 0, 999), round: num(note.r, 0, 9999), busy: note.p === 1, old: note.v !== GAME, at: now };
      this.folk.set(from, p);
      if (this.race && p.round === this.race.r && Array.isArray(note.e)) this.took(from, note.e);
      if (!age && (!old || old.gone)) this.hello(); // so that a newcomer hears of us at once
      this.on.change();
      return;
    }
    const p = this.folk.get(from);
    if (p) { p.at = now; p.gone = false; }
    if (note.t === 'at' && this.race && note.r === this.race.r) {
      const i = this.race.m.indexOf(from);
      const s = unpack(note.s);
      if (i >= 0 && s && !(note.q < (p?.q || 0))) { if (p) p.q = note.q; (this.race.far ??= {})[i] = s.progress; this.on.moves({ [i]: s }); }
    } else if (note.t === 'end' && this.race && note.r === this.race.r) this.took(from, note.e);
    else if (note.t === 'say' && p && SAYS[note.i] && now - (p.said || 0) > 700) { p.said = now; this.on.says({ name: p.name, i: this.players.find((q) => q.id === from)?.i ?? 0 }, SAYS[note.i]); }
    else if (note.t === 'go') this.heardGo(from, note);
  }

  /* ---- who is here ---- */
  get list() {
    const now = Date.now();
    const all = [{ id: this.id, name: this.name, since: this.since, wins: this.wins, here: true }];
    for (const [id, p] of this.folk) if (!p.gone && now - p.at < KNOWN) all.push({ id, name: p.name, since: p.since, wins: p.wins, here: now - p.at < HERE, busy: p.busy && p.round > (this.race?.r || 0) });
    return all.sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
  }

  place() { return this.list.findIndex((p) => p.id === this.id); }

  // Numbered 0 to 3: by their place in the race while there is one, by who came first otherwise.
  get players() {
    const all = this.list.slice(0, this.size);
    if (!this.race) return all.map((p, i) => ({ ...p, i }));
    const out = this.race.m.map((id, i) => { const p = all.find((q) => q.id === id) || this.folk.get(id); return { id, i, name: this.race.names[i], wins: p?.wins || 0, here: id === this.id || !!(p && (p.here ?? (Date.now() - p.at < HERE))), left: !p || !!p.gone }; });
    let next = out.length;
    for (const p of all) if (!this.race.m.includes(p.id) && next < 4) { out.push({ ...p, i: next, fresh: true }); next += 1; }
    return out;
  }

  get me() { return this.race ? this.race.m.indexOf(this.id) : this.place(); }

  // Somebody here still has the game of last time open.
  get old() { return [...this.folk.values()].find((p) => p.old && !p.gone && Date.now() - p.at < HERE)?.name || ''; }

  get racing() { return !!this.race && !this.race.done; }

  get ready() { return this.list.slice(0, this.size).filter((p) => p.here && !p.busy); }

  // Somebody else's race is on and we came in the middle.
  get late() { return !this.racing && this.list.some((p) => p.busy && p.here); }

  /* ---- once a second ---- */
  pulse() {
    this.tock = (this.tock || 0) + 1;
    if (!document.hidden && this.tock % 2 === 0) this.hello();
    if (!this.race && this.place() >= this.size) { this.close(); this.on.closed('full'); return; }
    this.settle();
    // The room is full and everybody is looking: whoever came first starts the race.
    const all = this.ready;
    if (!this.race && !this.late && all.length === this.size) { this.full = (this.full || 0) + 1; if (this.full === 3 && all[0].id === this.id) this.start(); } else this.full = 0;
    this.on.change();
  }

  start() {
    const all = this.ready;
    if (this.racing || this.late || all.length < 2) return;
    const r = Math.max(this.round, ...[...this.folk.values()].map((p) => p.round)) + 1;
    const go = { t: 'go', r, seed: Math.floor(Math.random() * 1e9), m: all.map((p) => p.id), names: all.map((p) => p.name) };
    const at = performance.now() + 4000;
    const tell = () => { if (this.open && this.race?.r === r) this.bus.say('m', { ...go, in: Math.max(0, Math.round(at - performance.now())) }); };
    this.begin(go, this.id, 4000);
    tell();
    setTimeout(tell, 500);
    setTimeout(tell, 1400);
  }

  heardGo(from, n) {
    const r = num(n.r, 0, 9999);
    if (!Array.isArray(n.m) || n.m.length < 2 || n.m.length > this.size || !n.m.every((x) => /^[a-f0-9]{8}$/.test(x))) return;
    // Two people pressed at the same moment: the same one wins on every screen.
    const same = this.race && r === this.race.r;
    if (r < this.round || (same && (from === this.race.by || from > this.race.by || this.race.start < performance.now()))) return;
    this.round = r;
    if (!n.m.includes(this.id)) { this.on.change(); return; }
    this.begin({ r, seed: Math.round(num(n.seed, 0, 1e9)), m: n.m, names: n.m.map((_, i) => cleanName(n.names?.[i]) || `שחקן ${i + 1}`) }, from, num(n.in, 0, 6000));
  }

  begin(go, by, wait) {
    this.round = go.r;
    this.race = { ...go, by, start: performance.now() + wait, ends: {}, done: false, table: [] };
    for (const p of this.folk.values()) p.q = 0;
    // The call to start goes out before the news that we are busy, or the others would think they came late.
    setTimeout(() => { if (this.open) this.hello(); }, 900);
    this.on.go(go.seed, wait);
  }

  // Ten times a second: where I am.
  at(run) { if (this.racing) this.bus.say('m', { t: 'at', r: this.race.r, s: pack(run) }); }

  // time: seconds at the last door, or null for somebody who was caught on the way; far: how much of the road
  end(time, far) {
    if (!this.race) return;
    const e = [time, +far.toFixed(4)];
    this.took(this.id, e);
    this.bus.say('m', { t: 'end', r: this.race.r, e });
    this.hello();
  }

  took(id, e) {
    const { race } = this;
    if (race.done || !race.m.includes(id) || race.ends[id] !== undefined || !Array.isArray(e) || !Number.isFinite(e[1])) return;
    const time = Number.isFinite(e[0]) ? num(e[0], 100, 3600) : null;
    race.ends[id] = [time, time === null ? num(e[1], 0, 4) : 4];
    if (time !== null) race.first ??= performance.now();
    this.settle();
  }

  // One word to everybody.
  say(i) { const now = Date.now(); if (!SAYS[i] || now - this.said < 900) return; this.said = now; this.bus.say('m', { t: 'say', i }); this.on.says({ name: this.name, i: Math.max(0, this.me), mine: true }, SAYS[i]); }

  settle() {
    const { race } = this;
    if (!race || race.done) return;
    const now = Date.now();
    const out = (id) => id !== this.id && race.ends[id] === undefined && (() => { const p = this.folk.get(id); return !p || p.gone || now - p.at > LOST; })();
    // First those who made it, by time; then the rest, by how far they got.
    const order = race.m.map((id, i) => ({ i, id, time: race.ends[id]?.[0] ?? null, far: race.ends[id]?.[1] ?? this.far(i), in: race.ends[id] !== undefined, left: out(id) })).sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.far - a.far || a.i - b.i);
    race.table = order.filter((x) => x.in);
    if (!race.table.length) return;
    // Everyone is done, or has left, or two and a half minutes have passed since the first came in.
    if (race.m.every((id) => race.ends[id] !== undefined || out(id)) || (race.first && performance.now() - race.first > 150000)) {
      race.done = true;
      race.table = order;
      if (order[0].id === this.id) this.wins += 1;
      this.hello();
    }
    this.on.change();
  }

  // How far somebody was when last heard of.
  far(i) { return this.race.far?.[i] || 0; }

  close() {
    if (!this.open) return;
    this.open = false;
    clearInterval(this.beat);
    document.removeEventListener('visibilitychange', this.wakeUp);
    if (this.bus?.farewell) this.bus.shout(this.bus.farewell);
    setTimeout(() => this.bus?.close(), 250);
  }
}
