// The frame around every game: start screen, stages, rooms, results, scores and controls.
import { byId } from './list.js';
import { COLOURS, PALETTE, Stage, able, clamp, dye } from './stage.js';
import { Table } from './table.js';
import { Door } from '../game/room.js';
import { Sound } from '../game/audio.js';
import { cleanName } from '../game/names.js';
import { newCode, readCode, SAYS } from '../game/room.js';
import { resultCard } from '../game/card.js';
import { every } from '../game/ticker.js';
import { dropSeat, freeSeat, keepSeat, lastSeat, seatOf } from '../game/seat.js';

const LOADERS = {
  drive: () => import('./games/drive.js'), bowl: () => import('./games/bowl.js'), pool: () => import('./games/pool.js'), golf: () => import('./games/golf.js'), hoops: () => import('./games/hoops.js'),
  penalty: () => import('./games/penalty.js'), ski: () => import('./games/ski.js'), wing: () => import('./games/wing.js'), dark: () => import('./games/dark.js'),
};
const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const touch = matchMedia('(pointer: coarse)');
// Fingers rather than a mouse; a window as narrow as a phone counts as well.
let touched = false;
const touchy = () => touched || touch.matches || matchMedia('(any-pointer: coarse)').matches || (innerWidth < 700 && innerHeight > innerWidth);
const ID = document.body.dataset.game.startsWith('%') ? location.pathname.split('/')[2] : document.body.dataset.game;
const info = byId(ID);
const store = (key, fallback) => { try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return { ...fallback }; } };
const num = (n) => Math.round(n).toLocaleString('en-US');

class Shell {
  constructor() {
    this.info = info;
    // The name and the sound are the same in all the games.
    this.who = store('life-race', { name: '', nick: '', id: '', mute: false });
    if (!this.who.id) { this.who.id = crypto.randomUUID?.() || String(Math.random()).slice(2); this.keepWho(); }
    this.saved = store(`arcade-${ID}`, { open: 0, best: [], stars: [], sent: 0, pass: '' });
    this.mode = 'menu';
    this.level = Math.min(this.saved.open, info.levels.length - 1);
    this.sound = new Sound(this.who.mute);
    this.keys = new Set();
    this.held = new Set();
    this.touches = new Map();
    this.gifts = [];
    this.wait = 0;
  }

  keepWho() { try { localStorage.setItem('life-race', JSON.stringify({ ...store('life-race', {}), name: this.who.name, nick: this.who.nick, id: this.who.id, mute: this.who.mute })); } catch { /* private mode */ } }

  keep() { try { localStorage.setItem(`arcade-${ID}`, JSON.stringify(this.saved)); } catch { /* private mode */ } }

  get total() { return info.levels.reduce((n, _, i) => n + (this.saved.best[i] || 0), 0); }

  get stars() { return info.levels.reduce((n, _, i) => n + (this.saved.stars[i] || 0), 0); }

  /* ------------------------------------------------------------ start -- */
  async open() {
    document.title = `${info.title} | המשחקים של אמיר שאול`;
    $('#name').textContent = info.title;
    $('#name').classList.toggle('long', info.title.length > 9);
    $('#t-home > p').textContent = info.line;
    $('.how.touch').textContent = info.touch;
    $('.how.keys').textContent = info.keys;
    $('#r-what').textContent = `${info.levels.length} שלבים אחד אחרי השני, כל אחד במכשיר שלו. ${info.coop ? 'כאן משחקים ביחד, ומי שתיקן יותר מקבל יותר נקודות.' : 'צוברים נקודות בכל שלב, ובסוף יש מנצח.'}`;
    this.bind();
    this.tab('home');
    this.drawLevels();
    let part = 0;
    const step = (p) => p.then((v) => { part += 1; $('#play').textContent = `טוען... ${Math.min(99, Math.round((part / 5) * 100))}%`; return v; });
    const level = await able();
    try { this.stage = new Stage($('#view'), level, `/race/3/card-${ID}.webp`); } catch { $('#menu').hidden = true; $('#hud').hidden = true; $('#sorry').hidden = false; const code = readCode(new URLSearchParams(location.search).get('room')); if (code) { const door = new Door(code, { road: `${ID}/`, flat: true, change: () => {} }); addEventListener('pagehide', () => door.close()); } return; }
    this.stage.onLost = () => { if (!this.room) this.pause(); };
    const fit = () => { this.aside(); document.body.classList.toggle('fingers', touchy()); };
    this.stage.onSize = fit;
    addEventListener('touchstart', () => { if (!touched) { touched = true; fit(); } }, { passive: true });
    fit();
    const letters = Promise.race([Promise.all(['אב', 'AI'].map((t) => document.fonts.load('900 80px NSH', t))), new Promise((ok) => { setTimeout(ok, 2500); })]);
    try {
      const { default: Game } = await step(LOADERS[ID]());
      await step(letters);
      this.game = new Game(this.stage, this);
      await step(this.game.load());
      this.game.show?.(this.level);
      this.stage.tick = (dt) => this.tick(dt);
      this.stage.step(0.016);
      await step(this.stage.rehearse());
    } catch (e) {
      console.error(e);
      const b = $('#play');
      b.disabled = false;
      b.textContent = 'הטעינה נכשלה. לנסות שוב';
      b.addEventListener('click', () => location.reload(), { once: true, capture: true });
      return;
    }
    for (const q of ['#play', '#tab-solo', '#friends']) $(q).disabled = false;
    this.ready = true;
    this.homeText();
    if (import.meta.env.DEV) window.__a = this;
    this.stage.start((dt) => this.tick(dt));
    this.code = readCode(new URLSearchParams(location.search).get('room'));
    if (this.code) { this.openRoom(); const me = this.before(this.code); if (me.id && cleanName(me.name)) { this.nick = me.name; $('#r-name').value = me.name; this.create(); } }
  }

  homeText() {
    if (!this.ready) return;
    const n = Math.min(this.saved.open, info.levels.length - 1);
    const done = this.saved.open >= info.levels.length;
    $('#play').textContent = !this.saved.open ? 'מתחילים' : done ? 'משחקים שוב' : `ממשיכים לשלב ${n + 1}`;
    $('#far').textContent = this.total ? `${num(this.total)} נקודות · ${this.stars} מתוך ${info.levels.length * 3} כוכבים` : `${info.levels.length} שלבים. לבד או עם חברים.`;
  }

  tab(name) {
    $('#t-home').hidden = name !== 'home';
    $('#t-solo').hidden = name !== 'solo';
    document.body.dataset.tab = name;
    for (const [id, n] of [['#tab-home', 'home'], ['#tab-solo', 'solo']]) if (n === name) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
  }

  drawLevels() {
    $('#levels').replaceChildren(...info.levels.map(([title, text], i) => {
      const b = el('button');
      const got = this.saved.stars[i] || 0;
      b.type = 'button';
      b.role = 'radio';
      b.disabled = i > this.saved.open;
      b.setAttribute('aria-checked', String(i === this.level));
      b.tabIndex = i === this.level ? 0 : -1;
      b.setAttribute('aria-label', `שלב ${i + 1}: ${title}. ${b.disabled ? 'נעול' : `${got} מתוך 3 כוכבים`}`);
      b.title = text;
      const s = el('em');
      if (b.disabled) s.textContent = 'נעול'; else { s.append('★'.repeat(got)); s.append(el('span', '', '★'.repeat(3 - got))); }
      b.append(el('small', '', `שלב ${i + 1}`), el('b', '', title), s);
      b.addEventListener('click', () => this.pick(i));
      return b;
    }));
    $('#go').textContent = `מתחילים את שלב ${this.level + 1}`;
  }

  pick(i) {
    if (i > this.saved.open || i < 0 || i >= info.levels.length) return;
    const had = $('#levels').contains(document.activeElement);
    this.level = i;
    this.drawLevels();
    if (had) $('#levels').children[i].focus({ preventScroll: true });
    if (this.mode === 'menu') this.game?.show?.(i);
  }

  /* ----------------------------------------------------------- playing -- */
  show(mode) {
    this.mode = mode;
    this.since = performance.now();
    document.body.dataset.mode = mode;
    $('#paused').hidden = mode !== 'paused';
    $('#over').hidden = mode !== 'over';
    $('#cam').hidden = mode !== 'watch';
    if (mode !== 'run') { this.keys.clear(); this.held.clear(); this.touches.clear(); $('#stick').hidden = true; $('#hint').hidden = true; $('#pop').replaceChildren(); }
    this.stage.idle = mode === 'paused';
    this.aside();
  }

  // The start screen covers part of the picture: what matters moves to the part that is left.
  aside() { const { stage } = this; stage.shift = this.mode === 'menu' ? (stage.tall ? [0, 0.01] : [0.245, 0]) : this.mode === 'watch' ? (stage.tall ? [0, 0.13] : stage.H < 520 ? [-0.17, 0.04] : null) : this.mode === 'over' ? (stage.tall ? [0, 0.23] : [-0.17, 0]) : null; }

  // Alone, on a stage of one's choice.
  solo(level) {
    this.sound.wake();
    this.level = level;
    this.room = null;
    this.set = { level, seed: Math.floor(Math.random() * 1e9), solo: true, me: 0, players: [{ i: 0, name: 'אתם', me: true }] };
    this.begin(3000);
  }

  begin(wait) {
    this.pass();
    this.done = false;
    this.result = null;
    this.shown = {};
    this.hint('');
    $('#goal').textContent = '';
    $('#extra').replaceChildren();
    $('#rivals').replaceChildren();
    $('#toast').replaceChildren();
    all('.way u').forEach((u) => u.remove());
    $('.way').hidden = !this.game.way;
    if (this.game.way) for (const p of this.set.players) if (!p.me) { const u = el('u'); u.style.background = COLOURS[p.i]; u.dataset.i = p.i; $('.way').append(u); }
    this.makePads(this.game.pads || []);
    this.rest();
    this.game.begin(this.set);
    this.started = false;
    this.count = performance.now() + (this.game.quick && this.set.solo ? Math.min(wait, 700) : wait);
    this.tock = 0;
    this.show('run');
    const [title, text] = info.levels[this.set.level];
    this.toast(`שלב ${this.set.level + 1}<b>${title}</b>${text}`, 'ch', 2600);
    this.sound.start();
    this.stage.wake();
  }

  tick(dt) {
    const now = performance.now();
    if (this.mode === 'run' && !this.started) {
      const left = this.count - now;
      if (left <= 0) { this.started = true; $('#count').hidden = true; this.game.go?.(); this.sound.play('chapter'); } else if (left < 3000 && !this.game.quick) {
        const n = Math.ceil(left / 1000);
        if (n !== this.tock) { this.tock = n; $('#count').hidden = false; $('#count').replaceChildren(el('span', '', String(n))); this.sound.play('land'); }
      }
    }
    this.pad();
    this.game.tick(dt, this.started && this.mode === 'run');
    if (this.room && this.started && !this.done && now - (this.told || 0) > 95) { this.told = now; const a = this.game.at?.(); if (a) this.room.at(a); }
  }

  /* what a game may ask for */
  // From one place to another in the blink of an eye.
  cut() { const f = $('#flash'); f.classList.remove('on', 'dip'); f.getBoundingClientRect(); f.classList.add('dip'); }

  hud({ score, sub, goal, bar, others }) {
    const s = this.shown;
    if (score !== undefined && s.score !== score) { s.score = score; $('#score').textContent = typeof score === 'number' ? num(score) : score; }
    if (sub !== undefined && s.sub !== sub) { s.sub = sub; $('#sub').textContent = sub; }
    if (goal !== undefined && s.goal !== goal) { s.goal = goal; $('#goal').innerHTML = goal; }
    if (bar !== undefined) { $('.wire i').style.transform = `scaleX(${clamp(bar, 0, 1)})`; $('.way b').style.right = `${clamp(bar, 0, 1) * 100}%`; }
    if (others) for (const [i, v] of others) { const u = $(`.way u[data-i="${i}"]`); if (u) u.style.right = `${clamp(v, 0, 1) * 100}%`; }
  }

  // The others' results so far, in the corner. list: [[i, text]]
  board(list) {
    const t = JSON.stringify(list);
    if (this.shown.board === t) return;
    this.shown.board = t;
    $('#rivals').replaceChildren(...list.map(([i, text]) => { const li = el('li'); const dot = el('i'); dot.style.background = COLOURS[i]; li.append(dot, el('span', '', this.nameOf(i)), el('b', '', String(text))); return li; }));
  }

  nameOf(i) { const p = this.set?.players.find((q) => q.i === i); return !p ? '' : p.me ? 'אתם' : p.name; }

  toast(html, cls = '', ms = 2200) {
    const d = el('div', cls);
    d.innerHTML = html;
    d.style.animationDuration = `${ms}ms`;
    const box = $('#toast');
    while (box.children.length > 1) box.firstChild.remove();
    box.append(d);
    setTimeout(() => d.remove(), ms);
  }

  pop(text, cls = '') { const b = el('b', cls, text); $('#pop').replaceChildren(b); clearTimeout(this.popped); this.popped = setTimeout(() => b.remove(), 1600); }

  hint(text) { $('#hint').hidden = !text; $('#hint svg').style.display = 'none'; if (text) $('#hint p').textContent = text; }

  flash() { const f = $('#flash'); f.classList.remove('on', 'dip'); f.getBoundingClientRect(); f.classList.add('on'); }

  buzz(ms) { navigator.vibrate?.(ms); }

  post(e) { this.room?.post(e); }

  get boss() { return !this.room || this.room.boss === this.room.me; }

  // Seconds since the start. With friends the clock on the wall counts: a page that was stuck for a moment is not ahead for it.
  time(t) { return this.room && this.started ? Math.max(t, (performance.now() - this.count) / 1000) : t; }

  gone(i) { return !!this.room?.race && this.room.lost(this.room.race.m[i]); }

  // The stage is over for this player.
  // r: { ok, points, stars, title, note, lines: [[label, value]], v, text }
  finish(r) {
    if (this.done) return;
    this.done = true;
    this.result = r;
    $('#hint').hidden = true;
    if (this.room) { this.room.end(r.v ?? r.points, r.text ?? num(r.points)); if (r.ok) this.unlock(r); this.showRoom(); return; }
    const n = this.set.level;
    const last = n === info.levels.length - 1;
    const better = r.points > (this.saved.best[n] || 0);
    this.unlock(r);
    $('#stars').replaceChildren(...(r.ok ? ['★'.repeat(r.stars), el('span', '', '★'.repeat(3 - r.stars))] : []));
    $('#stars').setAttribute('aria-label', `${r.stars} מתוך 3 כוכבים`);
    $('#o-t').textContent = r.title;
    $('#o-p').textContent = r.note || '';
    $('#over .sums').replaceChildren(...[['נקודות', num(r.points)], ...(r.lines || [])].map(([k, v]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', String(v))); return d; }));
    const f = $('#over form.name');
    f.hidden = !(better && this.total > this.saved.sent);
    f.classList.remove('done');
    f.querySelector('input').value = this.who.name || '';
    f.querySelector('button').disabled = false;
    f.querySelector('button').textContent = 'לשמור בטבלה';
    f.querySelector('p').textContent = f.hidden ? '' : `בסך הכול ${num(this.total)} נקודות.`;
    $('#again').textContent = r.ok ? (last ? 'כל השלבים' : 'השלב הבא') : 'עוד ניסיון';
    $('#retry').hidden = !r.ok;
    this.show('over');
    $('#over .told').textContent = '';
    this.sound.play(r.ok ? 'win' : 'caught');
    setTimeout(() => { if (this.mode === 'over' && document.activeElement === document.body) $('#again').focus({ preventScroll: true }); }, 950);
  }

  unlock(r) {
    const n = this.set.level;
    this.saved.best[n] = Math.max(this.saved.best[n] || 0, Math.round(r.points));
    if (r.ok) { this.saved.stars[n] = Math.max(this.saved.stars[n] || 0, r.stars); this.saved.open = Math.max(this.saved.open, n + 1); }
    for (let i = 0; i < info.levels.length; i += 1) { this.saved.best[i] ??= 0; this.saved.stars[i] ??= 0; }
    this.keep();
    this.drawLevels();
    this.homeText();
  }

  next() {
    const { ok } = this.result;
    const n = this.set.level;
    if (!ok) { this.solo(n); return; }
    if (n === info.levels.length - 1) { this.home(); this.tab('solo'); return; }
    this.solo(n + 1);
  }

  pause() {
    if (this.mode !== 'run') return;
    $('#paused .restart').hidden = !!this.room;
    $('#p-race').hidden = !this.room;
    $('#p-how').textContent = touch.matches ? info.touch : info.keys;
    // With friends the game goes on; the card only asks whether to leave.
    if (this.room) { $('#paused').hidden = false; $('#resume').focus({ preventScroll: true }); return; }
    this.paused = performance.now();
    this.show('paused');
    this.sound.stop();
    this.game.hush?.();
    $('#resume').focus({ preventScroll: true });
  }

  resume() { if (this.room && this.mode === 'run') { $('#paused').hidden = true; return; } if (this.mode !== 'paused') return; if (!this.started) this.count += performance.now() - this.paused; this.show('run'); this.sound.wake(); this.sound.start(); this.stage.wake(); }

  home() {
    this.game.hush?.();
    this.sound.stop();
    $('#count').hidden = true;
    $('#toast').replaceChildren();
    this.level = Math.min(this.saved.open, info.levels.length - 1);
    this.set = null;
    this.started = false;
    this.show('menu');
    this.tab('home');
    this.drawLevels();
    this.homeText();
    this.game.show?.(this.level);
    this.stage.wake();
  }

  /* ------------------------------------------------------------ rooms -- */
  step(name) { this.drawn = ''; for (const s of ['r-new', 'r-join', 'r-wait', 'r-table']) $(`#${s}`).hidden = s !== name; }

  openRoom() {
    this.back = document.activeElement;
    $('#room').hidden = false;
    this.step('r-new');
    const joining = !!this.code;
    $('#r-t').textContent = joining ? 'הזמינו אתכם לשחק' : 'משחק בקבוצה';
    $('#r-sizes').hidden = joining;
    $('#r-have').hidden = joining;
    $('#r-go').textContent = joining ? 'נכנסים לחדר' : 'פותחים חדר';
    $('#r-go').disabled = false;
    $('#r-say').textContent = '';
    $('#r-name').value = joining ? this.nick || '' : this.nick || this.who.nick || '';
    $('#r-name').removeAttribute('aria-invalid');
    this.door?.close();
    this.door = null;
    if (joining) {
      // The room is heard already here, so that everybody knows the link works.
      const t0 = Date.now();
      this.inside = [];
      this.door = new Door(this.code, { road: `${ID}/`, id: this.before(this.code).id, change: (names, up) => { this.inside = names; if (!this.door || $('#r-go').disabled) return; $('#r-say').textContent = names.length ? `בחדר: ${names.join(', ')}. מחכים רק לכם.` : !up ? 'מתחברים לחדר...' : Date.now() - t0 > 7000 ? 'החיבור תקין, אבל המארח לא בחדר כרגע. אפשר להיכנס ולחכות לו.' : 'מחפשים את החדר...'; } });
    }
    if (joining) freeSeat(`${ID}/`, this.code).then((s) => { if (s && !$('#r-name').value) $('#r-name').value = s.name; }).catch(() => {});
    if (matchMedia('(pointer: fine)').matches) $('#r-name').focus({ preventScroll: true });
  }

  async create() {
    const typed = $('#r-name').value.trim();
    // Nobody is stopped by an empty box: he gets a name by his place.
    const name = typed ? cleanName(typed) : this.code ? `שחקן ${Math.min(4, (this.inside?.length || 1) + 1)}` : 'המארח';
    if (!name) { $('#r-say').textContent = 'צריך שם של 2 עד 14 אותיות, בלי קללות.'; $('#r-name').setAttribute('aria-invalid', 'true'); $('#r-name').focus(); return; }
    $('#r-name').removeAttribute('aria-invalid');
    if (typed) { this.nick = name; this.who.nick = name; this.keepWho(); }
    this.sound.wake();
    $('#r-go').disabled = true;
    $('#r-go').textContent = 'מתחברים...';
    $('#r-say').textContent = '';
    const code = this.code || newCode($('#r-new input[name=size]:checked').value);
    const room = new Table(ID, info.levels.length, {
      change: () => this.showRoom(),
      go: (race, wait) => this.goRoom(race, wait),
      moves: (i, a) => { if (this.set && !this.set.solo) this.game.moves?.(i, a); },
      fact: (i, e) => { if (this.set && !this.set.solo) this.game.fact?.(i, e); },
      closed: (why) => this.lost({ full: 'החדר מלא.', kicked: 'המארח הוציא אתכם מהחדר.', shut: 'המארח סגר את החדר.' }[why]),
      news: (t) => this.toast(t),
      full: () => { $('#r-say').textContent = 'החדר מלא כרגע. בודקים אם מישהו התנתק...'; },
      away: () => this.stage.asleep,
      says: (who, what) => this.talk(who, what),
    }, { cap: this.game.cap || 150 });
    this.room = room;
    const same = this.door?.id;
    this.door?.close();
    this.door = null;
    try {
      await room.enter(name, code, { ...(same ? { id: same } : {}), ...(this.code ? await seatOf(`${ID}/`, code, typed && name) : { first: true }) });
      this.code = code;
      this.remember();
      this.address(code);
      this.step('r-wait');
      this.showRoom();
    } catch (e) {
      room.close();
      if (this.room !== room) return; // left meanwhile
      this.room = null;
      if (e.message === 'full') this.forget();
      this.openRoom();
      $('#r-say').textContent = e.message === 'full' ? 'החדר מלא. אפשר לפתוח חדר חדש.' : 'אין חיבור לחדר כרגע. נסו שוב בעוד רגע.';
    }
  }

  // A phone may load the page again when one comes back from another app. Then we return as the same player.
  before(code) { return lastSeat(`${ID}/`, code); }

  remember() { const { room } = this; keepSeat(`${ID}/`, room.code, { id: room.id, since: room.since, name: room.name, c: room.slot }); }

  forget() { dropSeat(`${ID}/`, this.code); this.code = ''; this.address(''); }

  address(code) { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u); }

  get link() { return `${location.origin}/games/${ID}?room=${this.room.code}`; }

  async invite(b = $('#r-share')) {
    try {
      if (navigator.share && touch.matches) await navigator.share({ title: info.title, text: info.invite, url: this.link });
      else { await navigator.clipboard.writeText(this.link); b.textContent = 'הקישור הועתק'; setTimeout(() => { b.textContent = 'שליחת קישור לחברים'; }, 2500); }
    } catch { /* closed without sharing */ }
  }

  async copy() {
    const b = $('#r-copy');
    try { await navigator.clipboard.writeText(this.room.code); b.textContent = 'הועתק'; } catch { const r = document.createRange(); r.selectNodeContents($('#r-code')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'הקוד מסומן'; }
    setTimeout(() => { b.textContent = 'העתקה'; }, 2500);
  }

  goRoom(race, wait) {
    const { room } = this;
    dye(race.c);
    $('#room').hidden = true;
    $('#board').hidden = true;
    this.set = { level: race.lv, seed: race.seed, solo: false, me: race.m.indexOf(room.id), players: race.names.map((name, i) => ({ i, name, me: race.m[i] === room.id })) };
    this.begin(wait);
  }

  lost(why) { this.room = null; this.forget(); this.home(); this.openRoom(); $('#r-say').textContent = why; }

  leave() { const { room } = this; this.room = null; this.door?.close(); this.door = null; $('#net').hidden = true; $('#paused').hidden = true; if (room?.hosting && !room.race) room.shut(); else room?.close(); this.forget(); $('#room').hidden = true; if (this.mode !== 'menu') this.home(); }

  // Draws what the room is doing right now.
  showRoom() {
    const { room } = this;
    if (!room?.id || !room.open) return;
    const { race } = room;
    $('#net').hidden = !(room.racing && room.deaf);
    if (room.racing && !this.done && (this.mode === 'run' || this.mode === 'paused')) return;
    if (race?.done && !this.done) { this.done = true; this.game.hush?.(); }
    if (race && !race.done && this.set && !this.set.solo && this.done) { this.watching(); return; }
    const boss = room.players.find((p) => p.host)?.name || '';
    const dot = (p) => { const i = el('i'); i.style.background = PALETTE[p.c] || COLOURS[p.i]; return i; };
    if (Date.now() - (this.kept || 0) > 5000) { this.kept = Date.now(); this.remember(); }
    const button = (id, on, off, text) => { $(id).hidden = !on; $(id).disabled = !!off; if (text) $(id).textContent = text; };
    if (race && this.set && !this.set.solo) {
      this.step('r-table');
      this.remember();
      if (this.mode !== 'raced') { this.show('raced'); this.sound.play(race.table[0]?.pts && race.table.find((x) => x.id === room.id)?.pts === race.table[0].pts ? 'win' : 'skill'); this.game.hush?.(); }
      $('#room').hidden = false;
      // More than one may be first.
      const cup = race.last ? race.total || [] : race.table;
      const first = cup.filter((x) => x.pts && x.pts === cup[0].pts);
      const mine = first.some((x) => x.id === room.id);
      const names = first.map((x) => race.names[x.i]).join(' ו־');
      $('#r-t').textContent = !first.length ? 'השלב נגמר' : first.length > 1 ? (mine ? (race.last ? 'הגביע מתחלק, וגם שלכם' : 'תיקו במקום הראשון') : `תיקו: ${names}`) : mine ? (race.last ? 'הגביע שלכם!' : 'ניצחתם בשלב!') : `${race.last ? 'הגביע' : 'השלב'} של ${names}`;
      $('#r-rows').replaceChildren(...(race.total || []).map((t) => {
        const r = race.table.find((x) => x.i === t.i);
        const li = el('li', t.id === room.id ? 'me' : '');
        li.append(el('b', '', String(1 + race.total.filter((x) => x.pts > t.pts).length)), dot({ c: race.c[t.i] }), el('span', 'who', t.name), el('small', '', r.in ? r.text : r.left ? 'התנתק' : 'לא הספיק'), el('em', '', String(t.pts)), el('small', 'pts', `+${r.pts}`));
        return li;
      }));
      const many = room.ready.length > 1;
      const nextName = !race.last && info.levels[race.lv + 1][0];
      const fresh = room.news && Date.now() - room.news.at < 9000 ? `${room.news.text} ` : '';
      $('#r-more').textContent = fresh + (!room.up ? 'מתחברים מחדש...' : race.missed ? 'החיבור שלכם נפל באמצע השלב.' : race.cut ? 'החיבור לחברים נפל, אז השלב נסגר כאן.' : !many ? `נשארתם לבד בחדר. קוד החדר: ${room.code}.` : race.last ? `כל ${info.levels.length} השלבים מאחוריכם. כל אחד יכול להתחיל גביע חדש.` : `שלב ${race.lv + 2} מתוך ${info.levels.length}, ${nextName}, מתחיל בעוד ${Math.max(0, race.rest ?? room.pace)} שניות.`);
      button('#r-again', true, many && room.late, /הועתק/.test($('#r-again').textContent) ? '' : !many ? 'שליחת קישור לחברים' : race.last ? 'גביע חדש' : 'השלב הבא');
      return;
    }
    if ($('#r-wait').hidden) return;
    const { hosting } = room;
    $('#r-t').textContent = room.late ? 'הם באמצע שלב' : `${room.ready.length} מתוך ${room.size} בחדר`;
    $('#r-code').textContent = room.code;
    // Drawn again only when something has changed: a button must not vanish under a finger.
    const key = JSON.stringify([room.players.map((q) => [q.id, q.name, q.host, q.here, q.away, q.busy]), hosting, room.size]);
    if (key !== this.drawn) $('#r-people').replaceChildren(...Array.from({ length: room.size }, (_, i) => {
      const p = room.players[i];
      const li = el('li', p ? (p.id === room.id ? 'me' : '') : 'empty');
      if (!p) { li.append(dot({ i }), el('span', 'who', 'מקום פנוי')); return li; }
      li.append(dot(p), el('span', 'who', p.name), el('small', '', [p.host ? 'מארח' : '', p.id === room.id ? 'אתם' : p.busy ? 'משחק' : !p.here ? 'לא מחובר כרגע' : p.away ? 'בחלון אחר' : p.host ? '' : 'מוכן'].filter(Boolean).join(' · ')));
      if (hosting && p.id !== room.id) { const b = el('button', 'kick', 'הוצאה'); b.type = 'button'; b.setAttribute('aria-label', `להוציא את ${p.name} מהחדר`); b.addEventListener('click', () => room.kick(p.id)); li.append(b); }
      return li;
    }));
    this.drawn = key;
    const n = room.ready.length;
    const { old, waiting } = room;
    $('#r-hint').textContent = !room.up ? 'מתחברים מחדש...' : old ? `אצל ${old} פתוחה גרסה ישנה של המשחק. צריך לרענן שם את הדף.` : room.late ? 'תיכנסו בשלב הבא.' : room.flat && n < room.size ? 'מישהו פתח את הקישור בדפדפן בלי תמיכה בתלת־ממד, ולכן הוא לא יכול להיכנס. שינסה בכרום, בספארי או באדג׳.' : waiting && n < room.size ? waiting === 1 ? 'מישהו פתח את הקישור ועוד לא לחץ על ״נכנסים לחדר״.' : `${waiting} פתחו את הקישור ועוד לא לחצו על ״נכנסים לחדר״.` : !hosting ? `מחכים ש${boss} יתחיל.` : n > 1 ? 'אתם המארחים. המשחק מתחיל כשתלחצו.' : Date.now() - room.since > 60000 ? 'החיבור שלכם תקין, ועוד אף אחד לא פתח את הקישור. החדר נשאר פתוח.' : 'שלחו את הקישור. אפשר לעבור לוואטסאפ ולחזור, החדר נשאר פתוח.';
    button('#r-start', room.free, n < 2 || room.late, n < 2 ? 'מתחילים (צריך עוד אחד)' : n < room.size ? `מתחילים עם ${n}` : 'מתחילים');
    button('#r-share', room.players.length < room.size);
    $('#r-wait .shut').textContent = hosting ? 'סגירת החדר' : 'יציאה';
  }

  // Finished before the others: their game can be watched until it is over.
  watching(by = 0) {
    const { race } = this.room;
    const left = race.m.map((id, i) => i).filter((i) => i !== this.set.me && race.ends[race.m[i]] === undefined && !this.gone(i));
    if (!left.length) return;
    if (this.mode !== 'watch') { this.show('watch'); $('#room').hidden = true; }
    if (!left.includes(this.eye) || by) this.eye = left[(Math.max(0, left.indexOf(this.eye)) + by + left.length) % left.length];
    this.game.watch?.(this.eye);
    $('#cam-name').textContent = race.names[this.eye];
    $('#cam-name').style.color = COLOURS[this.eye];
    $('#cam-at').textContent = `עדיין משחק. אתם סיימתם עם ${this.result?.text ?? num(this.result?.points || 0)}.`;
    $('#cam-prev').hidden = left.length < 2;
    $('#cam-next').hidden = left.length < 2;
  }

  talk({ name, c, mine }, text) {
    const p = el('p');
    const b = el('b', '', mine ? 'אתם' : name);
    b.style.color = PALETTE[c] || '#fff';
    p.append(b, text);
    $('#talks').append(p);
    while ($('#talks').children.length > 3) $('#talks').firstChild.remove();
    setTimeout(() => p.remove(), 3200);
    this.sound.play('say');
  }

  /* ----------------------------------------------------------- scores -- */
  // The server's stamp of when this player first came here.
  async pass() {
    if (!this.saved.pass) try { this.saved.pass = (await (await fetch('/api/arcade?pass=1')).json()).pass || ''; this.keep(); } catch { /* asked again at the next stage */ }
    return this.saved.pass;
  }

  async openBoard(mine) {
    this.back = document.activeElement;
    $('#board').hidden = false;
    $('#board .shut').focus({ preventScroll: true });
    if (mine) { this.fill(mine.list, mine); return; }
    const list = $('#board ol');
    list.replaceChildren(el('li', 'note', 'טוען...'));
    try {
      const r = await fetch(`/api/arcade?game=${ID}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      this.fill(d.list, d);
    } catch { list.replaceChildren(el('li', 'note', 'הטבלה לא זמינה כרגע. נסו שוב בעוד רגע.')); }
  }

  fill(rows, more = {}) {
    const list = $('#board ol');
    if (!rows?.length) { list.replaceChildren(el('li', 'note', 'עוד אין כאן אף אחד. השלב הראשון שתעברו פותח את הטבלה.')); $('#b-sum').textContent = ''; return; }
    list.replaceChildren(...rows.map((r, i) => {
      const li = el('li', more.place === i + 1 ? 'me' : '');
      li.append(el('b', '', String(i + 1)), el('span', 'who', r.n), el('small', '', r.c >= info.levels.length ? 'סיים הכול' : `${r.c} שלבים`), el('em', '', num(r.s)));
      return li;
    }));
    $('#b-sum').textContent = more.place > rows.length ? `אתם במקום ${more.place} מתוך ${more.all}.` : more.all > rows.length ? `${more.all} שחקנים בטבלה.` : 'הניקוד הוא הסכום של השיא בכל שלב.';
    list.querySelector('.me')?.scrollIntoView({ block: 'nearest' });
  }

  async submit(f) {
    const input = f.querySelector('input');
    const button = f.querySelector('button');
    const say = f.querySelector('p');
    const name = cleanName(input.value);
    if (!name) { say.textContent = 'צריך שם של 2 עד 14 אותיות, בלי קללות.'; input.focus(); return; }
    input.value = name;
    this.who.name = name;
    this.keepWho();
    button.disabled = true;
    button.textContent = 'שומר...';
    say.textContent = '';
    try {
      const r = await fetch('/api/arcade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: ID, name, id: this.who.id, pass: await this.pass(), best: this.saved.best }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      button.textContent = 'נשמר';
      f.classList.add('done');
      this.saved.sent = this.total;
      this.keep();
      say.textContent = `מקום ${d.place} מתוך ${d.all}.`;
      this.openBoard(d);
    } catch (e) {
      button.disabled = false;
      button.textContent = 'לשמור בטבלה';
      say.textContent = /[א-ת]/.test(e.message) ? e.message : 'אין חיבור כרגע. נסו שוב.';
    }
  }

  async shareCard(b) {
    const label = b.textContent;
    const told = b.closest('section').querySelector('.told');
    told.textContent = '';
    b.disabled = true;
    b.textContent = 'מצלם...';
    try {
      const undo = this.game.pose?.();
      this.stage.draw();
      const line = `${this.result.ok ? 'עברתי את' : 'הגעתי עד'} שלב ${this.set.level + 1}: ${info.levels[this.set.level][0]}`;
      const file = new File([await resultCard(this.stage.gl.domElement, { score: num(this.result.points), line, note: 'תעקפו אותי?', title: info.title, link: 'amirshaul.online/games' }).finally(() => undo?.())], `${ID}.jpg`, { type: 'image/jpeg' });
      const url = `https://www.amirshaul.online/games/${ID}`;
      const text = `עשיתי ${num(this.result.points)} נקודות ב${info.title}. תעקפו אותי?`;
      if (touch.matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text} ${url}` }); told.textContent = 'נשלח. עכשיו תורם לנסות.'; } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        const copied = await navigator.clipboard?.writeText(`${text} ${url}`).then(() => true, () => false);
        told.textContent = `התמונה נשמרה בתיקיית ההורדות${copied ? ', והטקסט עם הקישור הועתק.' : '.'}`;
      }
    } catch (e) { told.textContent = e.name === 'AbortError' ? 'השיתוף בוטל.' : 'השיתוף לא הצליח. אפשר לנסות שוב, או לצלם את המסך.'; }
    b.disabled = false;
    b.textContent = label;
  }

  get fingers() { return touchy(); }

  /* --------------------------------------------------------- controls -- */
  makePads(list) {
    $('#pads').replaceChildren(...list.map((p) => {
      const b = el('button', `pad ${p.side || 'r'} ${p.all ? 'all' : ''}${p.arrow ? ' arrow' : ''}`, p.arrow ? '' : p.label);
      if (p.arrow) { b.setAttribute('aria-label', p.label); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p.arrow < 0 ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'}" /></svg>`; }
      b.type = 'button';
      b.id = `pad-${p.id}`;
      b.style.setProperty('--px', `${p.x || 0}px`);
      b.style.setProperty('--py', `${p.y || 0}px`);
      if (p.gauge) b.append(el('i'));
      const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* made up in a test */ } this.held.add(p.id); b.classList.add('on'); this.game.press?.(p.id); };
      const off = () => { if (!this.held.has(p.id)) return; this.held.delete(p.id); b.classList.remove('on'); this.game.release?.(p.id); };
      b.addEventListener('pointerdown', on);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
      return b;
    }));
  }

  label(id, text) { const b = $(`#pad-${id}`); if (b && b.firstChild?.nodeValue !== text) b.firstChild.nodeValue = text; }

  gauge(id, v) { const i = $(`#pad-${id} i`); if (i) i.style.transform = `scaleX(${clamp(v, 0, 1)})`; }

  // Left and right together: keys, a controller's stick, or a finger held on one side of the screen.
  steer() {
    let v = this.axis?.[0] || 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) v -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) v += 1;
    if (this.held.has('left')) v -= 1;
    if (this.held.has('right')) v += 1;
    if (this.game.sides) for (const t of this.touches.values()) v += t.x < this.stage.W / 2 ? -1 : 1;
    return clamp(v, -1, 1);
  }

  // The stick that appears under the thumb. zone: 'left' keeps the right half for looking around.
  get stick() {
    for (const t of this.touches.values()) if (t.stick) { const r = 58; const dx = (t.x - t.x0) / r; const dy = (t.y - t.y0) / r; const l = Math.max(1, Math.hypot(dx, dy)); return [dx / l, dy / l]; }
    return null;
  }

  // With no thumb on it the stick waits in its corner, so that one sees there is one.
  rest() {
    const s = $('#stick');
    if (typeof this.game.stick !== 'string') { s.hidden = true; return; }
    s.hidden = false;
    s.classList.add('rest');
    s.style.left = '';
    s.style.top = '';
    s.firstChild.style.transform = '';
  }

  pad() {
    const g = navigator.getGamepads?.().find?.((q) => q?.connected);
    if (!g) { this.axis = null; return; }
    const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);
    this.axis = [dead(g.axes[0] || 0), dead(g.axes[1] || 0), dead(g.axes[2] || 0), dead(g.axes[3] || 0)];
    const names = ['Space', 'ShiftLeft', 'KeyE', 'KeyF', '', '', 'ArrowDown', 'ArrowUp', '', 'KeyP', '', '', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    this.pressed ??= [];
    names.forEach((code, i) => { if (!code) return; const on = !!g.buttons[i]?.pressed; if (on === !!this.pressed[i]) return; this.pressed[i] = on; if (on) this.keyDown(code); else this.keyUp(code); });
  }

  keyDown(code) {
    if (code === 'KeyP') { if (this.mode === 'paused' || !$('#paused').hidden) this.resume(); else if (this.mode === 'run') this.pause(); return; }
    if (this.mode === 'watch' && (code === 'ArrowLeft' || code === 'ArrowRight')) { this.watching(code === 'ArrowLeft' ? 1 : -1); return; }
    if (this.mode !== 'run' || this.keys.has(code)) return;
    this.keys.add(code);
    this.game.key?.(code);
  }

  keyUp(code) { if (this.keys.delete(code)) this.game.keyUp?.(code); }

  bind() {
    const view = $('#view');
    const spot = (e) => ({ x: e.clientX, y: e.clientY });
    view.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'run') return;
      e.preventDefault();
      try { view.setPointerCapture(e.pointerId); } catch { /* made up in a test */ }
      const t = { id: e.pointerId, ...spot(e), x0: e.clientX, y0: e.clientY, t0: performance.now(), type: e.pointerType, path: [[e.clientX, e.clientY, performance.now()]] };
      const zone = this.game.stick;
      if (typeof zone === 'string' && (e.pointerType !== 'mouse' || touchy()) && ![...this.touches.values()].some((q) => q.stick) && (zone === 'any' || e.clientX < this.stage.W * 0.45)) { t.stick = true; const s = $('#stick'); s.hidden = false; s.classList.remove('rest'); s.style.left = `${t.x0}px`; s.style.top = `${t.y0}px`; s.firstChild.style.transform = ''; }
      this.touches.set(e.pointerId, t);
      if (!t.stick) this.game.down?.(t);
    });
    view.addEventListener('pointermove', (e) => {
      const t = this.touches.get(e.pointerId);
      if (!t) { if (this.mode === 'run') this.game.hover?.(spot(e)); return; }
      t.dx = e.clientX - t.x;
      t.dy = e.clientY - t.y;
      Object.assign(t, spot(e));
      t.path.push([t.x, t.y, performance.now()]);
      if (t.path.length > 60) t.path.shift();
      if (t.stick) { const s = this.stick; $('#stick').firstChild.style.transform = `translate(${s[0] * 44}px, ${s[1] * 44}px)`; } else this.game.move?.(t);
    });
    const end = (e) => { const t = this.touches.get(e.pointerId); if (!t) return; this.touches.delete(e.pointerId); if (t.stick) this.rest(); else this.game.up?.(t, e.type === 'pointercancel'); };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.key === 'Escape') { this.stepBack(); return; }
      if (/INPUT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Space|Enter|NumpadEnter)$/.test(e.code) && /^(over|raced)$/.test(this.mode) && performance.now() - this.since < 900) { e.preventDefault(); return; }
      if (/^[pPפ]$/.test(e.key) && e.code !== 'KeyP') { this.keyDown('KeyP'); return; }
      if (e.code === 'KeyM') { $('#mute').click(); return; }
      if (this.room && /^Digit[1-4]$/.test(e.code)) { this.room.say(Number(e.code[5]) - 1); return; }
      const box = $('#levels');
      if (box.contains(document.activeElement)) { const by = { ArrowRight: -1, ArrowUp: -3, ArrowLeft: 1, ArrowDown: 3 }[e.key]; if (by) { e.preventDefault(); this.pick(clamp(this.level + by, 0, Math.min(this.saved.open, info.levels.length - 1))); return; } }
      if (this.mode === 'run' && /^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault();
      if (!e.repeat) this.keyDown(e.code);
    });
    addEventListener('keyup', (e) => { if (e.code === 'Space' && /^(over|raced)$/.test(this.mode) && performance.now() - this.since < 900) e.preventDefault(); this.keyUp(e.code); });
    addEventListener('blur', () => this.keys.clear());
    addEventListener('contextmenu', (e) => { if (e.target === view) e.preventDefault(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'run' && !this.room) this.pause(); this.sound.stop(); this.game?.hush?.(); } else if (this.mode === 'run' || this.mode === 'watch') this.sound.start(); });
    addEventListener('pagehide', () => { this.was = !!this.room; this.room?.close(); });
    addEventListener('pageshow', (e) => { if (e.persisted && this.was) location.reload(); });
    // With friends the game goes on while this page is behind another one.
    let behind = 0;
    let unseen = -9999;
    every(100, () => {
      const now = performance.now();
      const { stage } = this;
      if (!stage) return;
      if (stage.asleep && !stage.still) unseen = now;
      // In a page the browser does not paint, movements of the design would stand still half see-through.
      document.body.classList.toggle('idle', now - unseen < 3500);
      if (!this.game || !stage.tick || !stage.asleep || stage.still || (this.room ? !/^(run|watch)$/.test(this.mode) && document.hidden : document.hidden || this.mode === 'paused')) { behind = 0; return; }
      let left = behind ? Math.min(2.5, (now - behind) / 1000) : 0.1;
      behind = now;
      for (; left > 0.001; left -= 0.033) stage.step(Math.min(0.033, left));
      // Not hidden, only not asked for pictures: then the pictures come from here.
      if (!document.hidden && !stage.idle) { stage.draw(); stage.prep(); }
    });

    $('#play').addEventListener('click', () => { if (this.ready) this.solo(Math.min(this.saved.open, info.levels.length - 1)); });
    $('#go').addEventListener('click', () => this.solo(this.level));
    $('#tab-home').addEventListener('click', () => this.tab('home'));
    $('#tab-solo').addEventListener('click', () => this.tab('solo'));
    $('#table').addEventListener('click', () => this.openBoard());
    all('.see').forEach((b) => b.addEventListener('click', () => this.openBoard()));
    all('.shot').forEach((b) => b.addEventListener('click', () => this.shareCard(b)));
    all('.shut').forEach((b) => b.addEventListener('click', () => this.shut()));
    all('.to-home').forEach((b) => b.addEventListener('click', () => { if (this.room) this.leave(); else this.home(); }));
    $('#over form.name').addEventListener('submit', (e) => { e.preventDefault(); this.submit(e.target); });
    $('#again').addEventListener('click', () => this.next());
    $('#retry').addEventListener('click', () => this.solo(this.set.level));
    $('#pause').addEventListener('click', () => this.pause());
    $('#resume').addEventListener('click', () => this.resume());
    $('#paused .restart').addEventListener('click', () => this.solo(this.set.level));
    $('#mute').addEventListener('click', () => { this.who.mute = !this.who.mute; this.keepWho(); this.sound.setMuted(this.who.mute); this.muteLook(); });
    this.muteLook();
    $('#friends').addEventListener('click', () => this.openRoom());
    $('#r-new').addEventListener('submit', (e) => { e.preventDefault(); this.create(); });
    $('#r-have').addEventListener('click', () => { this.step('r-join'); $('#r-no').textContent = ''; $('#r-key').focus({ preventScroll: true }); });
    $('#r-back').addEventListener('click', () => this.openRoom());
    $('#r-join').addEventListener('submit', (e) => { e.preventDefault(); const code = readCode($('#r-key').value); if (!code) { $('#r-no').textContent = 'קוד חדר הוא ספרה וחמש אותיות, למשל 2ABCDE.'; return; } this.code = code; this.openRoom(); });
    $('#r-start').addEventListener('click', () => this.room?.start());
    $('#r-again').addEventListener('click', () => { if (!this.room) return; if (this.room.ready.length < 2) this.invite($('#r-again')); else this.room.start(); });
    $('#r-share').addEventListener('click', () => this.invite());
    $('#r-copy').addEventListener('click', () => this.copy());
    $('#r-leave').addEventListener('click', () => this.leave());
    $('#cam-prev').addEventListener('click', () => this.watching(-1));
    $('#cam-next').addEventListener('click', () => this.watching(1));
    $('#cam-home').addEventListener('click', () => this.leave());
    all('.says').forEach((box) => box.replaceChildren(...SAYS.map((t, i) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', () => this.room?.say(i)); return b; })));
  }

  // Escape closes what can be opened again and stops the clock. A room or a result is left only by its own button.
  stepBack() {
    if (!$('#board').hidden || !$('#r-new').hidden && !$('#room').hidden || !$('#r-join').hidden && !$('#room').hidden) { this.shut(); return; }
    if (!$('#room').hidden) return;
    if (this.mode === 'paused' || !$('#paused').hidden) this.resume(); else if (this.mode === 'run') this.pause(); else if (this.mode === 'menu') this.tab('home');
  }

  shut() { if (!$('#board').hidden) $('#board').hidden = true; else if (!$('#room').hidden) this.leave(); this.back?.focus?.(); }

  muteLook() { $('#mute').setAttribute('aria-pressed', String(this.who.mute)); }
}

new Shell().open();
