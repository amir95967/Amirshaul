// A private room for 2 to 4 friends. Everyone says who they are and what they do, and everyone works out
// the same list, the same start and the same results from that. Whoever opened it is the host: only the host
// starts a game, chooses, and may take somebody out. If the host leaves, the next one takes over.
import { Bus } from './bus.js';
import { cleanName } from './names.js';
import { every } from './ticker.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no letters that look alike
// The first digit of the code is how many may play.
export const newCode = (size) => size + Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => ABC[n % ABC.length]).join('');
export const readCode = (v) => { const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[234][A-Z0-9]{5}$/.test(s) ? s : ''; };
export const SAYS = ['יאללה!', 'כל הכבוד', 'חחחח', 'תיזהרו'];

const HERE = 6500; // heard from in this time: connected right now
const HOST = 90000; // while waiting, the host may be quiet for this long (sending the link in another app) before the next one takes over
const HOST2 = 12000; // the same once a game has begun
const KNOWN = 600000; // heard from in this time: still has a place in the room
const LOST = 25000; // heard by nobody for this long in a game: out of it
const YIELD = 12000; // quiet for this long: his place goes to somebody who is here, if there is no other
const JUDGE = 3500; // the others wait this long for the results from the one who writes them
const nap = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const ALONE = 45000; // hearing nobody at all for this long: it is this side that has lost the others
export const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
export const plain = (t) => String(t ?? '').replace(/[<>&]/g, '').slice(0, 40);
const ID = /^[a-f0-9]{8}$/;

// Somebody has opened the link and is still writing a name. He tells the room so, and hears who is inside.
// change(names of those inside, is the line up)
export class Door {
  constructor(code, { road = '', id, change, flat = false }) {
    this.inside = new Map();
    this.bus = new Bus(road + code, id, (kind, from, note, age) => {
      if (kind === 'b') this.inside.delete(from); else if (kind === 'h' && age < 20) this.inside.set(from, { name: cleanName(note.n) || 'שחקן', since: num(note.s, 0, 9e15), boss: !!note.o });
      this.told();
    }, () => { this.knock(); this.told(); });
    this.id = this.bus.id;
    this.told = () => { if (!this.off) change([...this.inside.values()].sort((a, b) => a.since - b.since).map((p) => p.name), this.bus.lines.some((l) => l.up)); };
    this.knock = () => { if (!this.off) this.bus.say('m', { t: 'door', ...(flat ? { x: 1 } : {}) }); };
    this.bus.open().then(() => { this.beat = every(2000, this.knock); if (this.off) this.beat(); }).catch(() => {});
  }

  close() { this.off = true; this.beat?.(); this.bus.close(); }
}

export class Meeting {
  // on: { change, go(race, wait), closed(why), says(who, what), news(text), ... }
  // rules: the version of the game; road: what is put before the code to keep games apart; cap: seconds left once somebody is done
  constructor(on, { rules, road = '', cap = 150, pace = 30 } = {}) { Object.assign(this, { on, rules, road, cap, pace, slot: -1, hush: true, seen: new Map(), folk: new Map(), doors: new Map(), round: 0, race: null, open: true, option: {}, out: new Set() }); }

  // me: what this page already was in the room, if it had to load again; me.first: it has just been opened, nobody can be inside
  async enter(name, code, me = {}) {
    this.code = code;
    this.size = Number(code[0]);
    this.name = name;
    this.since = me.since || Date.now();
    this.slot = Number.isInteger(me.c) ? me.c : -1;
    this.bus = new Bus(this.road + code, me.id, (k, from, note, age) => this.hear(k, from, note, age), (up) => { this.up = up; if (up) this.hello(); this.on.change(); });
    this.id = this.bus.id;
    await this.bus.open();
    await new Promise((ok, no) => {
      const t = performance.now();
      let n = 0;
      const look = setInterval(() => {
        n += 1; // a page that was busy for a while has not listened yet: the clock alone does not decide
        if (this.up) { clearInterval(look); ok(); } else if (!this.open || (performance.now() - t > 14000 && n > 50)) { clearInterval(look); no(new Error('net')); }
      }, 100);
    });
    this.said = 0;
    this.quiet = Date.now();
    if (!me.first) await this.listen(!!me.id && !!me.since);
    if (!this.open) throw new Error('left');
    this.pick();
    this.hush = false;
    this.hello();
    this.beat = every(1000, () => this.pulse());
    this.wakeUp = () => { if (!document.hidden) this.bus.wake(); this.hello(); this.pulse(); };
    document.addEventListener('visibilitychange', this.wakeUp);
    // Others may have come in at the same moment.
    if (!me.first) await nap(900);
    if (this.place() >= this.size) throw new Error('full');
  }

  // Before saying a word: who is inside, and is one of them who does not answer any more this same person?
  async listen(known) {
    const t0 = Date.now();
    for (let n = 0; this.open; n += 1) {
      if (n % 6 === 0) this.bus.say('m', { t: 'door' });
      await nap(250);
      const t = Date.now() - t0;
      if (t < 1300) continue;
      const others = this.list.filter((p) => p.id !== this.id);
      const alive = (p) => (this.folk.get(p.id)?.live || 0) > t0;
      const twin = known ? null : others.find((p) => p.name === this.name && !alive(p)) || others.find((p) => p.name === this.name);
      if (twin && !alive(twin) && t < 4600) continue;
      if (twin && !alive(twin)) {
        // He himself, from another tab or another device: he goes on where he was.
        this.heir = twin.id;
        this.since = twin.since;
        this.wins = twin.wins;
        this.slot = this.folk.get(twin.id).c;
        this.inherit?.(twin.id, this.id);
        this.folk.get(twin.id).gone = true;
        this.folk.get(twin.id).left = Date.now();
      } else if (twin) this.name = [2, 3, 4].map((k) => `${this.name.slice(0, 12)} ${k}`).find((x) => !others.some((p) => p.name === x)) || this.name;
      if (this.place() < this.size || t > 14000 || others.every(alive)) return;
      this.on.full?.();
    }
  }

  // Everybody keeps one colour for as long as the room lives. Of two with the same one, whoever came later changes.
  pick() {
    const others = this.list.filter((p) => p.id !== this.id);
    const { slot, since, id } = this;
    if (slot >= 0 && slot < 4 && !others.some((p) => p.c === slot && (p.since < since || (p.since === since && p.id < id)))) return;
    this.slot = [0, 1, 2, 3].find((c) => !others.some((p) => p.c === c)) ?? 0;
  }

  hello() {
    if (!this.open || !this.bus || this.hush) return;
    this.spoke = Date.now();
    const { race } = this;
    const now = Date.now();
    const note = { v: this.rules, n: this.name, s: this.since, c: this.slot, r: this.round, ...(this.heir ? { z: this.heir } : {}), p: this.racing ? 1 : 0, a: (this.on.away?.() ?? document.hidden) ? 1 : 0, e: race?.ends[this.id] ?? null, k: [...this.folk].filter(([, p]) => !p.gone && now - p.at < HERE).map(([id]) => id), ...this.more?.() };
    if (this.host === this.id) { note.o = this.option; if (this.out.size) note.x = [...this.out].slice(-6); }
    // Whoever missed the call to start, or the end, hears of it here.
    if (race && !race.done) note.g = { ...this.callOf(race), in: Math.round(race.start - performance.now()) };
    if (race?.done) note.d = this.sheet(race);
    this.bus.say('h', note);
  }

  hear(kind, from, note, age = 0) {
    if (!this.open) return;
    const now = Date.now() - age * 1000;
    if (this.out.has(from)) return;
    if (kind === 'b') { const p = this.folk.get(from); if (p) { p.gone = true; p.at = 0; p.left = Date.now(); } this.settle(); this.on.change(); return; }
    if (!age) this.quiet = Date.now();
    if (kind === 'h') {
      const old = this.folk.get(from);
      if (!old && this.folk.size > 12) return;
      if (old && age && (old.at > now || now < (old.left || 0) + 1500)) return; // an old note told late, or from before he left
      const p = { ...old, name: cleanName(note.n) || 'שחקן', since: num(note.s, 0, 9e15), wins: num(note.w, 0, 999), c: [0, 1, 2, 3].includes(note.c) ? note.c : -1, live: age ? old?.live || 0 : Date.now(), round: num(note.r, 0, 9999), busy: note.p === 1, away: note.a === 1, old: note.v !== this.rules, at: now, gone: false, ears: Array.isArray(note.k) ? note.k.filter((x) => ID.test(x)).slice(0, 12) : [] };
      // Loaded again in the middle of a game: he is here, but not in that game any more.
      const { race: on } = this;
      if (!age && on && !on.done && on.m.includes(from) && note.p !== 1 && p.round < on.r && performance.now() - on.start > 3000) p.quit = on.r; else if (p.busy && on && p.round === on.r) p.quit = 0;
      this.folk.set(from, p);
      // The same person in a new page: the place he left without a word is his again.
      const ghost = !age && ID.test(note.z) && note.z !== this.id ? this.folk.get(note.z) : null;
      if (ghost && !ghost.heir && (ghost.gone || Date.now() - ghost.at > 3500)) { ghost.gone = true; ghost.heir = from; ghost.left = Date.now(); this.inherit?.(note.z, from); }
      this.learn?.(note);
      if (from === this.host) { if (note.o && typeof note.o === 'object') this.option = note.o; if (Array.isArray(note.x)) this.ban(note.x.filter((x) => ID.test(x))); if (!this.open) return; }
      if (!age && note.g && note.g.r > this.round) this.heardGo(from, note.g, note.g.in);
      if (this.race && p.round === this.race.r) { this.greeted?.(from, note); if (Array.isArray(note.e)) this.took(from, note.e); }
      if (!age && note.d?.r === this.race?.r) this.heardDone(from, note.d);
      // So that a newcomer hears of us at once, also from a tab whose own clock is slow.
      if (!age && (!old || old.gone || Date.now() - (this.spoke || 0) > 2600)) this.hello();
      this.on.change();
      return;
    }
    if (note.t === 'door') { if (note.x === 1) { this.flatAt = now; this.on.change(); return; } const first = !this.doors.has(from); this.doors.set(from, now); if (first) this.hello(); if (this.doors.size > 20) this.doors.clear(); this.on.change(); return; }
    const p = this.folk.get(from);
    if (p) { p.at = now; p.live = now; p.gone = false; }
    const { race } = this;
    const i = race && note.r === race.r ? race.m.indexOf(from) : -1;
    if (note.t === 'at' && i >= 0) {
      if (!Array.isArray(note.s) || note.s.length > 60 || !note.s.every(Number.isFinite) || note.q < (p?.q || 0)) return;
      if (p) p.q = note.q;
      // What has been closed stays closed, also for one who was counted out while his line was down.
      if (race.done) return;
      race.at[i] = note.s;
      this.moved(i, note, from);
    } else if (note.t === 'end' && i >= 0) this.took(from, note.e);
    else if (note.t === 'done' && race && note.r === race.r) this.heardDone(from, note.d);
    else if (note.t === 'say' && p && SAYS[note.i] && now - (p.said || 0) > 700) { p.said = now; this.on.says({ name: p.name, c: this.players.find((q) => q.id === from)?.c ?? 0 }, SAYS[note.i]); } else if (note.t === 'go') this.heardGo(from, note, note.in);
    else if (note.t === 'kick' && from === this.host && ID.test(note.id)) this.ban([note.id]);
    else if (note.t === 'shut' && from === this.host) { this.close(); this.on.closed('shut'); } else this.told?.(from, i, note);
  }

  /* ---- who is here ---- */
  get list() {
    const now = Date.now();
    const all = [{ id: this.id, name: this.name, since: this.since, wins: this.wins || 0, c: this.slot, here: true, away: false, quiet: 0 }];
    for (const [id, p] of this.folk) if (!p.gone && now - p.at < KNOWN) all.push({ id, name: p.name, since: p.since, wins: p.wins, c: p.c, here: now - p.at < HERE, away: p.away, quiet: now - p.at, busy: p.busy && p.round > (this.race?.r || 0) });
    all.sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
    // A place is kept for whoever has lost the connection, but not at the cost of somebody who is here.
    while (all.length > this.size) {
      const idle = all.filter((p) => p.quiet > YIELD).sort((a, b) => b.quiet - a.quiet)[0];
      if (!idle) break;
      all.splice(all.indexOf(idle), 1);
    }
    return all;
  }

  // Somebody is trying with a browser that cannot show the game.
  get flat() { return Date.now() - (this.flatAt || 0) < 6000; }

  // How many have opened the link and not come in yet.
  get waiting() { const now = Date.now(); return [...this.doors].filter(([id, at]) => now - at < 6000 && !(this.folk.has(id) && !this.folk.get(id).gone)).length; }

  place() { return this.list.findIndex((p) => p.id === this.id); }

  // Who decides: the first to come among those who are connected.
  get host() { return this.list.find((p) => p.id === this.id || p.quiet < (this.race ? HOST2 : HOST))?.id; }

  get hosting() { return this.host === this.id; }

  // Who may press start: the host; after a game anybody; and anybody when the host does not answer.
  get free() { return this.hosting || !!this.race?.done || (this.list.find((p) => p.id === this.host)?.quiet ?? 1e9) > 15000; }

  // Numbered 0 to 3: by their place in the game while there is one, by who came first otherwise.
  get players() {
    const all = this.list.slice(0, this.size);
    const { host } = this;
    if (!this.race) return all.map((p, i) => ({ ...p, i, host: p.id === host }));
    const out = this.race.m.map((id, i) => { const p = all.find((q) => q.id === id); const f = this.folk.get(id); return { id, i, name: this.race.names[i], wins: p?.wins || 0, c: this.race.c[i], here: id === this.id || !!p?.here, away: !!p?.away, left: id !== this.id && (!f || !!f.gone), host: id === host }; });
    let next = out.length;
    for (const p of all) if (!this.race.m.includes(p.id) && next < 4) { out.push({ ...p, i: next, fresh: true, host: p.id === host }); next += 1; }
    return out;
  }

  get me() { return this.race ? this.race.m.indexOf(this.id) : this.place(); }

  // Somebody here still has the game of last time open.
  get old() { return [...this.folk.values()].find((p) => p.old && !p.gone && Date.now() - p.at < HERE)?.name || ''; }

  get racing() { return !!this.race && !this.race.done; }

  get ready() { return this.list.slice(0, this.size).filter((p) => p.here && !p.busy); }

  // Somebody else's game is on and we came in the middle.
  get late() { return !this.racing && this.list.some((p) => p.busy && p.here); }

  // Heard by nobody for a while: neither here nor by anyone who is heard here.
  lost(id) {
    if (id === this.id) return false;
    const p = this.folk.get(id);
    if (!p || p.gone || this.out.has(id) || (this.race && p.quit === this.race.r)) return true;
    const now = Date.now();
    if (now - p.at < LOST) return false;
    return ![...this.folk].some(([other, q]) => other !== id && !q.gone && now - q.at < HERE && q.ears?.includes(id));
  }

  // For how long nobody at all has been heard, in seconds.
  get alone() { return (Date.now() - (this.quiet || Date.now())) / 1000; }

  // The same when it is not because all of them have said goodbye: then the fault may be on this side.
  get deaf() { return this.alone > 8 && !!this.race?.m.some((id) => id !== this.id && !this.out.has(id) && this.folk.get(id) && !this.folk.get(id).gone); }

  /* ---- what only the host may do ---- */
  kick(id) { if (!this.hosting || id === this.id) return; this.bus.say('m', { t: 'kick', id }); this.ban([id]); this.hello(); }

  ban(list) {
    if (list.includes(this.id)) { this.close(); this.on.closed('kicked'); return; }
    let news = false;
    for (const id of list) if (!this.out.has(id)) { this.out.add(id); this.folk.delete(id); news = true; }
    if (news) { this.settle(); this.on.change(); }
  }

  // Closes the room for everybody.
  shut() { if (this.hosting) this.bus.say('m', { t: 'shut' }); this.close(); }

  choose(o) { if (!this.hosting) return; Object.assign(this.option, o); this.hello(); this.on.change(); }

  /* ---- once a second ---- */
  pulse() {
    if (!this.open) return;
    if (Date.now() - (this.spoke || 0) > 1900) this.hello();
    if (!this.race && this.place() >= this.size) { this.close(); this.on.closed('full'); return; }
    this.pick();
    this.settle();
    this.next();
    this.gossip();
    this.on.change();
  }

  // After a game the next one starts by itself, so that nobody waits for somebody who has left.
  next() {
    const { race } = this;
    if (!race?.done || race.stay) return;
    const now = performance.now();
    const all = this.ready;
    if (all.length < 2 || this.late) { race.from = now; race.rest = null; return; }
    race.from ??= race.over;
    const gone = (now - race.from) / 1000;
    race.rest = Math.max(0, Math.ceil(this.pace - gone));
    // The first in the list calls it. If he does not, the next one does.
    if (gone > this.pace + 2.5 * Math.max(0, all.findIndex((p) => p.id === this.id))) this.start();
  }

  // Who has left, who lost the connection, who is back, and who is the host now.
  gossip() {
    const now = Date.now();
    const told = [];
    for (const [id, p] of this.folk) {
      const is = p.gone ? 'gone' : now - p.at < 9000 ? 'here' : 'quiet';
      const was = this.seen.get(id);
      if (was === is) continue;
      this.seen.set(id, is);
      if (!was || p.heir) continue;
      if (is === 'gone') told.push(`${p.name} יצא מהחדר`); else if (is === 'quiet') told.push(`${p.name} לא מחובר כרגע`); else told.push(`${p.name} חזר`);
    }
    const { host } = this;
    if (this.led && host && host !== this.led && this.folk.get(this.led)) told.push(host === this.id ? 'עכשיו אתם המארחים' : `${this.folk.get(host)?.name || ''} המארח עכשיו`);
    this.led = host;
    if (told.length) { this.news = { text: `${told.join('. ')}.`, at: now }; this.on.news(told.slice(0, 2).join('<b>') + (told.length > 1 ? '</b>' : '')); }
  }

  callOf(race) { return { r: race.r, seed: race.seed, m: race.m, names: race.names, c: race.c, o: race.o, ...this.callMore?.(race) }; }

  start() {
    const all = this.ready;
    if (!this.free || this.racing || this.late || all.length < 2) return;
    const r = Math.max(this.round, ...[...this.folk.values()].map((p) => p.round)) + 1;
    const go = { r, seed: Math.floor(Math.random() * 1e9), m: all.map((p) => p.id), names: all.map((p) => p.name), c: all.map((p) => p.c), o: { ...this.option }, ...this.plan?.(all) };
    const wait = 4500;
    const at = performance.now() + wait;
    const tell = () => { if (this.open && this.race?.r === r) this.bus.say('m', { t: 'go', ...go, in: Math.round(at - performance.now()) }); };
    this.begin(go, this.id, wait);
    tell();
    for (const t of [400, 1200, 2400]) setTimeout(tell, t);
  }

  heardGo(from, n, wait) {
    const r = num(n.r, 0, 9999);
    if (!Array.isArray(n.m) || n.m.length < 2 || n.m.length > 4 || !n.m.every((x) => ID.test(x)) || !(wait > -9000)) return;
    // Two people pressed at the same moment: the same one wins on every screen.
    const same = this.race && r === this.race.r;
    if (r < this.round || (same && (from === this.race.by || from > this.race.by || this.race.start < performance.now()))) return;
    this.round = r;
    if (!n.m.includes(this.id)) { this.on.change(); return; }
    this.begin({ ...n, r, seed: Math.round(num(n.seed, 0, 1e9)), m: n.m, names: n.m.map((_, i) => cleanName(n.names?.[i]) || `שחקן ${i + 1}`), o: n.o && typeof n.o === 'object' ? n.o : {} }, from, num(wait, 0, 6000));
  }

  begin(go, by, wait) {
    this.round = go.r;
    // Colours by player, not by place. Two alike cannot be told apart, so then it goes by place.
    const c = Array.isArray(go.c) && go.c.length === go.m.length && go.c.every((x) => [0, 1, 2, 3].includes(x)) && new Set(go.c).size === go.c.length ? go.c : go.m.map((_, i) => i);
    this.race = { ...this.read?.(go), c, had: this.wins || 0, r: go.r, seed: go.seed, m: go.m, names: go.names, o: go.o, by, start: performance.now() + wait, ends: {}, at: {}, done: false, table: [] };
    for (const p of this.folk.values()) p.q = 0;
    this.quiet = Date.now();
    // The call to start goes out before the news that we are busy, or the others would think they came late.
    setTimeout(() => this.hello(), 900);
    this.on.go(this.race, wait);
  }

  // Ten times a second: where I am, as a short list of numbers.
  tell(list, more) { if (this.racing) this.bus.say('m', { t: 'at', r: this.race.r, s: list.map((x) => (Number.isInteger(x) ? x : +x.toFixed(3))), ...more }); }

  // e: the result as this game counts it
  finish(e) {
    if (!this.race) return;
    this.took(this.id, e);
    this.bus.say('m', { t: 'end', r: this.race.r, e });
    this.hello();
  }

  took(id, e) {
    const { race } = this;
    if (!race || race.done || !race.m.includes(id) || race.ends[id] !== undefined) return;
    const v = this.valid(e);
    if (!v) return;
    race.ends[id] = v;
    if (this.first(v)) race.first ??= performance.now();
    this.settle();
  }

  // One word to everybody.
  say(i) { const now = Date.now(); if (!SAYS[i] || now - this.said < 900) return; this.said = now; this.bus.say('m', { t: 'say', i }); this.on.says({ name: this.name, c: this.slot, mine: true }, SAYS[i]); }

  settle() {
    const { race } = this;
    if (!race || race.done) return;
    race.table = this.order(race);
    const some = race.table.some((x) => x.in);
    const cut = this.deaf;
    // Hearing nobody means that the fault may be here: wait before calling everybody else gone.
    const over = race.m.every((id) => race.ends[id] !== undefined || this.lost(id)) && (!cut || this.alone * 1000 > ALONE);
    if ((some && over) || (race.first && performance.now() - race.first > this.cap * 1000)) {
      // One of them writes the results for all: the first in the list who is still here.
      race.due ??= performance.now();
      if (cut || race.m.find((id) => !this.lost(id)) === this.id || performance.now() - race.due > JUDGE) { this.conclude(); return; }
    } else race.due = undefined;
    race.table = race.table.filter((x) => x.in);
  }

  // sheet: the results as somebody else wrote them down
  conclude(sheet) {
    const { race } = this;
    race.done = true;
    race.over ??= performance.now() - (sheet?.ago || 0) * 1000;
    race.cut = !sheet && this.deaf;
    // How good a witness wrote it: the lower the better. One who heard nobody is the worst.
    race.w = sheet ? sheet.w : Math.max(0, race.m.indexOf(this.id)) + (race.cut ? 10 : 0);
    race.table = this.order(race);
    if (sheet) for (const x of race.table) x.left = !!sheet.t.find((q) => q[0] === x.i)?.[3];
    this.closing?.(race);
    if (!sheet) this.bus.say('m', { t: 'done', r: race.r, d: this.sheet(race) });
    this.hello();
    this.on.change();
  }

  // Everything the others need to show the very same table: the result of each, or how far he was last seen.
  sheet(race) { return { r: race.r, w: race.w, ago: Math.round((performance.now() - race.over) / 1000), t: race.table.map((x) => [x.i, race.ends[x.id] ?? null, race.ends[x.id] ? 0 : this.trace?.(race, x.i) || 0, x.left ? 1 : 0]) }; }

  heardDone(from, d) {
    const { race } = this;
    if (!race || !Array.isArray(d?.t) || d.t.length !== race.m.length || !d.t.every((q, _, all) => Array.isArray(q) && race.m[q[0]] && all.filter((x) => x[0] === q[0]).length === 1)) return;
    const w = Math.round(num(d.w, 0, 30));
    // Closed already: only a better witness counts, and only in the first moments. After that nothing changes any more.
    if (race.done ? w >= race.w || (performance.now() - race.over > 9000 && !race.cut) : w > 9) return;
    if (race.ends[this.id] === undefined) race.missed = true;
    for (const [i, e, seen] of d.t) { const id = race.m[i]; const v = Array.isArray(e) ? this.valid(e) : null; if (v) race.ends[id] = v; else { delete race.ends[id]; this.traced?.(race, i, seen); } }
    this.conclude({ t: d.t, w, ago: num(d.ago, 0, 600) });
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.beat?.();
    document.removeEventListener('visibilitychange', this.wakeUp);
    if (this.bus?.farewell) this.bus.shout(this.bus.farewell);
    setTimeout(() => this.bus?.close(), 300);
  }
}

/* ------------------------------------------- the race of the runner -- */
const STATES = ['run', 'caught', 'fell', 'wall', 'win'];
// Where a runner is: piece of road, distance, sideways, height, sliding, state, how far in the story, speed, rising or falling, metres.
const pack = (r) => [r.seg.id, +r.d.toFixed(2), +r.x.toFixed(2), +r.y.toFixed(2), r.slide > 0 ? 1 : 0, STATES.indexOf(r.state), +r.progress.toFixed(4), +r.speed.toFixed(1), Math.max(-1, Math.min(1, Math.round(r.vy / 8))), Math.round(r.dist)];
const unpack = (a) => (a.length === 10 ? { seg: Math.round(num(a[0], 0, 400)), d: num(a[1], -10, 400), x: num(a[2], -4, 4), y: num(a[3], 0, 4), slide: a[4] === 1, state: STATES[num(Math.round(a[5]), 0, 4)], progress: num(a[6], 0, 5), speed: num(a[7], 0, 40), vy: num(a[8], -1, 1) * 8, dist: num(a[9], 0, 99999) } : null);

export class Room extends Meeting {
  constructor(on) { super(on, { rules: 6 }); this.wins = 0; }

  enter(name, code, me = {}) { this.wins = me.wins || 0; return super.enter(name, code, me); }

  more() { return { w: this.wins }; }

  at(run) { this.tell(pack(run)); }

  moved(i, note) { const s = unpack(note.s); if (!s) return; (this.race.far ??= {})[i] = s; this.on.moves({ [i]: s }); }

  // time: seconds at the last door, or null for somebody who was caught on the way; far: how much of the road; dist: metres
  // did: whether he played at all
  end(time, far, dist, did) { this.finish([time, +far.toFixed(4), Math.round(dist), did ? 1 : 0]); }

  trace(race, i) { const f = race.far?.[i]; return f ? [+f.progress.toFixed(4), f.dist] : 0; }

  traced(race, i, seen) { (race.far ??= {})[i] = Array.isArray(seen) ? { progress: num(seen[0], 0, 5), dist: num(seen[1], 0, 99999) } : undefined; }

  valid(e) { return Array.isArray(e) && Number.isFinite(e[1]) ? [Number.isFinite(e[0]) ? num(e[0], 20, 3600) : null, num(e[1], 0, 5), num(e[2], 0, 99999), e[3] === 1 ? 1 : 0] : null; }

  first(e) { return e[0] !== null; }

  // First those who made it, by time; then the rest, by how far they got. Whoever never moved comes last.
  // Two with the same distance share a place.
  order(race) {
    return race.m.map((id, i) => { const e = race.ends[id]; const f = race.far?.[i]; return { i, id, time: e?.[0] ?? null, far: e?.[1] ?? f?.progress ?? 0, dist: Math.round(e?.[2] ?? f?.dist ?? 0), did: e ? e[3] : 1, in: e !== undefined, left: e === undefined && this.lost(id) }; })
      .sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.did - a.did || b.dist - a.dist || a.i - b.i)
      .map((x, n, all) => { const up = all[n - 1]; x.n = up && up.time === x.time && up.did === x.did && up.dist === x.dist ? up.n : n + 1; return x; });
  }

  closing(race) {
    race.won = race.table.filter((x) => x.n === 1 && x.did && (x.in || x.dist > 0));
    race.stay = !race.table.some((x) => x.did);
    this.wins = race.had + (race.won.some((x) => x.id === this.id) ? 1 : 0);
  }
}
