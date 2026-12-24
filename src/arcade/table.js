// A private room for 2 to 4 friends in any of the games. Nobody owns it: everyone says who they are and
// what they do, and everyone works out the same list, the same start and the same results from that.
import { Bus } from '../game/bus.js';
import { cleanName } from '../game/names.js';
import { ARCADE, CUP } from './list.js';
import { SAYS } from '../game/room.js';

const HERE = 4500; // heard from in this time: looking at the game now
const KNOWN = 150000; // heard from in this time: still counts as being in the room
const LOST = 14000; // silent for this long in a game: out of it
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const plain = (t) => String(t ?? '').replace(/[<>&]/g, '').slice(0, 40);

export class Table {
  // game: its id; levels: how many stages; on: { change, go(race, wait), moves(i, list), fact(i, e), closed(why), says(who, what) }
  constructor(game, levels, on, { cap = 150 } = {}) { Object.assign(this, { game, levels, on, cap, folk: new Map(), round: 0, race: null, open: true, cup: {}, pace: 9 }); }

  // me: what this browser tab already was in the room, if it had to load again
  async enter(name, code, me = {}) {
    this.code = code;
    this.size = Number(code[0]);
    this.name = name;
    this.since = me.since || Date.now();
    this.bus = new Bus(`${this.game}/${code}`, me.id, (k, from, note, age) => this.hear(k, from, note, age), (up) => { this.up = up; if (up) this.hello(); this.on.change(); });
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

  hello() { const { race } = this; this.bus.say('h', { v: ARCADE, n: this.name, s: this.since, r: this.round, p: this.racing ? 1 : 0, e: race?.ends[this.id] ?? null, f: race?.mine.length || 0 }); }

  hear(kind, from, note, age = 0) {
    const now = Date.now() - age * 1000;
    if (kind === 'b') { const p = this.folk.get(from); if (p) { p.gone = true; p.at = 0; } this.settle(); this.on.change(); return; }
    if (kind === 'h') {
      const old = this.folk.get(from);
      if (!old && this.folk.size > 12) return;
      const p = { name: cleanName(note.n) || 'שחקן', since: num(note.s, 0, 9e15), round: num(note.r, 0, 9999), busy: note.p === 1, old: note.v !== ARCADE, at: now, q: old?.q || 0, said: old?.said || 0, asked: old?.asked || 0 };
      this.folk.set(from, p);
      if (this.race && p.round === this.race.r) { this.behind(from, note.f); if (Array.isArray(note.e)) this.took(from, note.e); }
      if (!age && (!old || old.gone)) this.hello(); // so that a newcomer hears of us at once
      this.on.change();
      return;
    }
    const p = this.folk.get(from);
    if (p) { p.at = now; p.gone = false; }
    const { race } = this;
    const mine = race && note.r === race.r;
    const i = race ? race.m.indexOf(from) : -1;
    if (note.t === 'at' && mine && i >= 0) {
      this.behind(from, note.f);
      if (!Array.isArray(note.s) || note.s.length > 60 || !note.s.every(Number.isFinite) || note.q < (p?.q || 0)) return;
      if (p) p.q = note.q;
      (race.at ??= {})[i] = note.s;
      this.on.moves(i, note.s);
    } else if (note.t === 'fact' && mine && i >= 0) this.hearFact(from, i, note.k, note.e);
    else if (note.t === 'need' && mine && note.to === this.id) race.mine.slice(num(note.k, 0, 999), num(note.k, 0, 999) + 6).forEach((e, n) => this.bus.say('m', { t: 'fact', r: race.r, k: note.k + n, e }));
    else if (note.t === 'end' && mine) this.took(from, note.e);
    else if (note.t === 'say' && p && SAYS[note.i] && now - (p.said || 0) > 700) { p.said = now; this.on.says({ name: p.name, i: this.players.find((q) => q.id === from)?.i ?? 0 }, SAYS[note.i]); }
    else if (note.t === 'go') this.heardGo(from, note);
  }

  /* ---- things that must arrive, in order: a shot, a goal, a repair ---- */
  post(e) {
    const { race } = this;
    if (!race || race.done) return;
    race.mine.push(e);
    this.bus.say('m', { t: 'fact', r: race.r, k: race.mine.length - 1, e });
  }

  hearFact(from, i, k, e) {
    const { race } = this;
    const got = (race.got[i] ??= { n: 0, wait: new Map() });
    if (!Number.isInteger(k) || k < got.n || k > got.n + 200 || !e || typeof e !== 'object') return;
    got.wait.set(k, e);
    while (got.wait.has(got.n)) { const x = got.wait.get(got.n); got.wait.delete(got.n); got.n += 1; this.on.fact(i, x); }
    if (got.wait.size) this.behind(from, k + 1);
  }

  // Somebody has said more than has arrived here: ask for the rest.
  behind(from, n) {
    const { race } = this;
    const i = race.m.indexOf(from);
    const p = this.folk.get(from);
    if (i < 0 || !p || !(n > (race.got[i]?.n || 0)) || Date.now() - (p.asked || 0) < 450) return;
    p.asked = Date.now();
    this.bus.say('m', { t: 'need', r: race.r, to: from, k: race.got[i]?.n || 0 });
  }

  /* ---- who is here ---- */
  get list() {
    const now = Date.now();
    const all = [{ id: this.id, name: this.name, since: this.since, here: true }];
    for (const [id, p] of this.folk) if (!p.gone && now - p.at < KNOWN) all.push({ id, name: p.name, since: p.since, here: now - p.at < HERE, busy: p.busy && p.round > (this.race?.r || 0) });
    return all.sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
  }

  place() { return this.list.findIndex((p) => p.id === this.id); }

  // Numbered 0 to 3: by their place in the game while there is one, by who came first otherwise.
  get players() {
    const all = this.list.slice(0, this.size);
    if (!this.race) return all.map((p, i) => ({ ...p, i }));
    const out = this.race.m.map((id, i) => { const p = all.find((q) => q.id === id) || this.folk.get(id); return { id, i, name: this.race.names[i], here: id === this.id || !!(p && (p.here ?? (Date.now() - p.at < HERE))), left: this.lost(id) }; });
    let next = out.length;
    for (const p of all) if (!this.race.m.includes(p.id) && next < 4) { out.push({ ...p, i: next, fresh: true }); next += 1; }
    return out;
  }

  lost(id) { if (id === this.id) return false; const p = this.folk.get(id); return !p || !!p.gone || Date.now() - p.at > LOST; }

  get me() { return this.race ? this.race.m.indexOf(this.id) : this.place(); }

  // Whoever is first among those still playing speaks for what belongs to nobody, such as the monster.
  get boss() { return this.race ? this.race.m.findIndex((id) => !this.lost(id)) : 0; }

  get old() { return [...this.folk.values()].find((p) => p.old && !p.gone && Date.now() - p.at < HERE)?.name || ''; }

  get racing() { return !!this.race && !this.race.done; }

  get ready() { return this.list.slice(0, this.size).filter((p) => p.here && !p.busy); }

  // Somebody else's game is on and we came in the middle.
  get late() { return !this.racing && this.list.some((p) => p.busy && p.here); }

  /* ---- once a second ---- */
  pulse() {
    this.tock = (this.tock || 0) + 1;
    if (!document.hidden && this.tock % 2 === 0) this.hello();
    if (!this.race && this.place() >= this.size) { this.close(); this.on.closed('full'); return; }
    this.settle();
    const all = this.ready;
    // The room is full and everybody is looking: whoever came first starts the game.
    if (!this.race && !this.late && all.length === this.size) { this.full = (this.full || 0) + 1; if (this.full === 3 && all[0].id === this.id) this.start(); } else this.full = 0;
    // Between two stages of the cup the next one starts by itself.
    if (this.race?.done && !this.race.last && !document.hidden) {
      this.race.rest = (this.race.rest ?? this.pace) - 1;
      if (this.race.rest <= 0 && all.length > 1 && all[0].id === this.id && !this.late) this.start();
    }
    this.on.change();
  }

  start() {
    const all = this.ready;
    if (this.racing || this.late || all.length < 2) return;
    const r = Math.max(this.round, ...[...this.folk.values()].map((p) => p.round)) + 1;
    const { race } = this;
    const lv = race && !race.last ? race.lv + 1 : 0;
    const go = { t: 'go', r, lv, seed: Math.floor(Math.random() * 1e9), m: all.map((p) => p.id), names: all.map((p) => p.name), cup: all.map((p) => (lv ? this.cup[p.id] || 0 : 0)) };
    const at = performance.now() + 4500;
    const tell = () => { if (this.open && this.race?.r === r) this.bus.say('m', { ...go, in: Math.max(0, Math.round(at - performance.now())) }); };
    this.begin(go, this.id, 4500);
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
    this.begin({ r, lv: Math.round(num(n.lv, 0, this.levels - 1)), seed: Math.round(num(n.seed, 0, 1e9)), m: n.m, names: n.m.map((_, i) => cleanName(n.names?.[i]) || `שחקן ${i + 1}`), cup: n.m.map((_, i) => num(n.cup?.[i], 0, 999)) }, from, num(n.in, 0, 6000));
  }

  begin(go, by, wait) {
    this.round = go.r;
    this.cup = Object.fromEntries(go.m.map((id, i) => [id, go.cup[i]]));
    this.race = { ...go, by, start: performance.now() + wait, ends: {}, mine: [], got: {}, done: false, table: [], last: go.lv >= this.levels - 1 };
    for (const p of this.folk.values()) p.q = 0;
    // The call to start goes out before the news that we are busy, or the others would think they came late.
    setTimeout(() => { if (this.open) this.hello(); }, 900);
    this.on.go(this.race, wait);
  }

  // Ten times a second: where I am, as a short list of numbers.
  at(list) { if (this.racing) this.bus.say('m', { t: 'at', r: this.race.r, f: this.race.mine.length, s: list.map((x) => (Number.isInteger(x) ? x : +x.toFixed(3))) }); }

  // v: the result as a number, higher is better; text: the same for people
  end(v, text) {
    if (!this.race) return;
    const e = [+Number(v).toFixed(3), plain(text)];
    this.took(this.id, e);
    this.bus.say('m', { t: 'end', r: this.race.r, e });
    this.hello();
  }

  took(id, e) {
    const { race } = this;
    if (!race || race.done || !race.m.includes(id) || race.ends[id] !== undefined || !Array.isArray(e) || !Number.isFinite(e[0])) return;
    race.ends[id] = [num(e[0], -1e9, 1e9), plain(e[1])];
    race.first ??= performance.now();
    this.settle();
  }

  // One word to everybody.
  say(i) { const now = Date.now(); if (!SAYS[i] || now - this.said < 900) return; this.said = now; this.bus.say('m', { t: 'say', i }); this.on.says({ name: this.name, i: Math.max(0, this.me), mine: true }, SAYS[i]); }

  settle() {
    const { race } = this;
    if (!race || race.done) return;
    const order = race.m.map((id, i) => ({ i, id, v: race.ends[id]?.[0] ?? null, text: race.ends[id]?.[1] || '', in: race.ends[id] !== undefined })).sort((a, b) => (b.v ?? -1e12) - (a.v ?? -1e12) || a.i - b.i);
    race.table = order.filter((x) => x.in);
    if (!race.table.length) return;
    // Everyone is done, or has left, or enough time has passed since the first was done.
    if (race.m.every((id) => race.ends[id] !== undefined || this.lost(id)) || performance.now() - race.first > this.cap * 1000) {
      race.done = true;
      race.table = order;
      // Equal results get equal points.
      order.forEach((x, n) => { x.pts = !x.in ? 0 : n && order[n - 1].v === x.v ? order[n - 1].pts : CUP[n]; this.cup[x.id] = (this.cup[x.id] || 0) + x.pts; });
      race.total = race.m.map((id, i) => ({ i, id, name: race.names[i], pts: this.cup[id] || 0 })).sort((a, b) => b.pts - a.pts || a.i - b.i);
      this.hello();
    }
    this.on.change();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    clearInterval(this.beat);
    document.removeEventListener('visibilitychange', this.wakeUp);
    if (this.bus?.farewell) this.bus.shout(this.bus.farewell);
    setTimeout(() => this.bus?.close(), 250);
  }
}
