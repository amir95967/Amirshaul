// A private room for any of the nine games. The room itself is the runner's; here are the things that belong
// to these games: stages played one after another for a cup, and moves that must arrive in order.
import { Meeting, num, plain } from '../game/room.js';
import { ARCADE, CUP } from './list.js';

export class Table extends Meeting {
  // game: its id; levels: how many stages; on: also { moves(i, list), fact(i, e) }
  constructor(game, levels, on, { cap = 150 } = {}) { super(on, { rules: ARCADE, road: `${game}/`, cap, pace: 12 }); Object.assign(this, { levels, cup: {} }); }

  // u: how the cup stands, for one who had to load the page again
  more() { const { race } = this; return { f: race?.mine.length || 0, ...(race?.done ? { u: [race.lv, race.last ? 1 : 0, race.m.map((id) => [id, this.cup[id] || 0])] } : {}) }; }

  learn(note) {
    if (this.race || !Array.isArray(note.u) || !Array.isArray(note.u[2]) || note.u[2].length > 4) return;
    this.past = { lv: Math.round(num(note.u[0], 0, this.levels - 1)), last: note.u[1] === 1 };
    for (const q of note.u[2]) if (Array.isArray(q) && /^[a-f0-9]{8}$/.test(q[0])) this.cup[q[0]] = num(q[1], 0, 999);
    if (this.heir) this.cup[this.id] = Math.max(this.cup[this.id] || 0, this.cup[this.heir] || 0);
  }

  // Back under another number: his points go with him.
  inherit(was, now) { if (this.cup[was]) this.cup[now] = this.cup[was]; }

  greeted(from, note) { this.behind(from, note.f); }

  /* ---- things that must arrive, in order: a shot, a goal, a repair ---- */
  post(e) {
    const { race } = this;
    if (!race || race.done) return;
    race.mine.push(e);
    this.bus.say('m', { t: 'fact', r: race.r, k: race.mine.length - 1, e });
  }

  told(from, i, note) {
    const { race } = this;
    if (note.t === 'fact' && i >= 0) this.hearFact(from, i, note.k, note.e);
    else if (note.t === 'need' && i >= 0 && note.to === this.id) race.mine.slice(num(note.k, 0, 999), num(note.k, 0, 999) + 6).forEach((e, n) => this.bus.say('m', { t: 'fact', r: race.r, k: note.k + n, e }));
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

  // Whoever is first among those still playing speaks for what belongs to nobody, such as the monster.
  get boss() { return this.race ? this.race.m.findIndex((id) => !this.lost(id)) : 0; }

  /* ---- a stage of the cup ---- */
  plan(all) { const race = this.race || this.past; const lv = race && !race.last ? race.lv + 1 : num(this.option.stage, 0, this.levels - 1); return { lv, cup: all.map((p) => (race && !race.last ? this.cup[p.id] || 0 : 0)) }; }

  callMore(race) { return { lv: race.lv, cup: race.m.map((id) => race.was[id] || 0) }; }

  read(go) {
    const lv = Math.round(num(go.lv, 0, this.levels - 1));
    const was = Object.fromEntries(go.m.map((id, i) => [id, num(go.cup?.[i], 0, 999)]));
    this.cup = { ...was };
    return { lv, was, mine: [], got: {}, last: lv >= this.levels - 1 };
  }

  at(list) { this.tell(list, { f: this.race?.mine.length || 0 }); }

  moved(i, note, from) { this.behind(from, note.f); this.on.moves(i, note.s); }

  // v: the result as a number, higher is better; text: the same for people
  end(v, text) { this.finish([+Number(v).toFixed(3), plain(text)]); }

  valid(e) { return Array.isArray(e) && Number.isFinite(e[0]) ? [num(e[0], -1e9, 1e9), plain(e[1])] : null; }

  first() { return true; }

  order(race) { return race.m.map((id, i) => ({ i, id, v: race.ends[id]?.[0] ?? null, text: race.ends[id]?.[1] || '', in: race.ends[id] !== undefined, left: race.ends[id] === undefined && this.lost(id) })).sort((a, b) => (b.v ?? -1e12) - (a.v ?? -1e12) || a.i - b.i); }

  closing(race) {
    // Between two stages of the cup the next one starts by itself; a new cup does not.
    race.stay = race.last;
    // Equal results get equal points.
    race.table.forEach((x, n, all) => { x.pts = !x.in ? 0 : n && all[n - 1].v === x.v ? all[n - 1].pts : CUP[n]; });
    // Always counted from what it was before this stage, so that a result that is opened again is not counted twice.
    for (const x of race.table) this.cup[x.id] = (race.was[x.id] || 0) + x.pts;
    race.total = race.m.map((id, i) => ({ i, id, name: race.names[i], pts: this.cup[id] || 0 })).sort((a, b) => b.pts - a.pts || a.i - b.i);
  }
}
