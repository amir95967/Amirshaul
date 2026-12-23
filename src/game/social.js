// The screens around the run: the table of scores, writing a name, and the race room.
import { cleanName } from './names.js';
import { Room, readCode } from './room.js';

const $ = (s) => document.querySelector(s);
const PLACES = ['תיכון', 'צה״ל', 'אורט', 'Matrix', 'קלי'];
export const COLOURS = ['#ffc21a', '#4aa8ff', '#ff6a4d', '#56d68c'];
export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class Social {
  // game: { saved, save, state(), race(seed), leave(), rivals(list) }
  constructor(game) {
    this.game = game;
    if (!game.saved.id) { game.saved.id = crypto.randomUUID?.() || String(Math.random()).slice(2); game.save(); }
    $('#table').addEventListener('click', () => this.openBoard());
    document.querySelectorAll('.shut').forEach((b) => b.addEventListener('click', () => this.shut()));
    document.querySelectorAll('form.name').forEach((f) => f.addEventListener('submit', (e) => { e.preventDefault(); this.submit(f); }));
    document.querySelectorAll('.see').forEach((b) => b.addEventListener('click', () => this.openBoard()));
    $('#friends').addEventListener('click', () => this.openRoom());
    $('#r-new').addEventListener('submit', (e) => { e.preventDefault(); this.create(); });
    $('#r-start').addEventListener('click', () => this.room?.start());
    $('#r-share').addEventListener('click', () => this.invite());
    $('#r-again').addEventListener('click', () => this.room?.start());
    $('#r-leave').addEventListener('click', () => this.leave());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#board').hidden) this.shut(); });
    addEventListener('pagehide', () => this.room?.close());
    this.code = readCode(new URLSearchParams(location.search).get('room'));
  }

  shut() { $('#board').hidden = true; if (!$('#room').hidden) { this.leave(); } this.back?.focus?.(); }

  /* ---- scores ---- */
  async openBoard(mine) {
    this.back = document.activeElement;
    $('#board').hidden = false;
    $('#board .shut').focus({ preventScroll: true });
    if (mine) { this.fill(mine.list, mine); return; }
    const list = $('#board ol');
    list.replaceChildren(el('li', 'note', 'טוען...'));
    try {
      const r = await fetch('/api/scores');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      this.fill(d.list, d);
    } catch { list.replaceChildren(el('li', 'note', 'הטבלה לא זמינה כרגע. נסו שוב בעוד רגע.')); }
  }

  fill(rows, more = {}) {
    const list = $('#board ol');
    if (!rows?.length) { list.replaceChildren(el('li', 'note', 'עוד אין כאן אף אחד. הריצה הראשונה שלכם פותחת את הטבלה.')); $('#b-sum').textContent = ''; return; }
    list.replaceChildren(...rows.map((r, i) => {
      const li = el('li', more.place === i + 1 ? 'me' : '');
      li.append(el('b', '', String(i + 1)), el('span', 'who', r.n), el('small', '', r.w ? 'עד הסוף' : `עד ${PLACES[r.c] || ''}`), el('em', '', Number(r.s).toLocaleString('en-US')));
      return li;
    }));
    $('#b-sum').textContent = more.place > rows.length ? `אתם במקום ${more.place} מתוך ${more.all}.` : more.all > rows.length ? `${more.all} שחקנים בטבלה.` : '';
    list.querySelector('.me')?.scrollIntoView({ block: 'nearest' });
  }

  // Shows the name box under a finished run. legs is everything the server needs to play it again.
  offer(card, legs) {
    const f = $(`${card} form.name`);
    this.legs = legs;
    f.hidden = !legs;
    f.classList.remove('done');
    f.querySelector('input').value = this.game.saved.name || '';
    f.querySelector('button').disabled = false;
    f.querySelector('button').textContent = 'לשמור בטבלה';
    f.querySelector('p').textContent = '';
  }

  async submit(f) {
    const input = f.querySelector('input');
    const button = f.querySelector('button');
    const say = f.querySelector('p');
    const name = cleanName(input.value);
    if (!name) { say.textContent = 'צריך שם של 2 עד 14 אותיות, בלי קללות.'; input.focus(); return; }
    input.value = name;
    this.game.saved.name = name;
    this.game.save();
    button.disabled = true;
    button.textContent = 'שומר...';
    say.textContent = '';
    try {
      const r = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, id: this.game.saved.id, legs: this.legs }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      this.answer = d.score;
      button.textContent = 'נשמר';
      f.classList.add('done');
      say.textContent = d.better ? `מקום ${d.place} מתוך ${d.all}.` : `השיא שלכם נשאר ${d.best.toLocaleString('en-US')}, במקום ${d.place}.`;
      this.openBoard(d);
    } catch (e) {
      button.disabled = false;
      button.textContent = 'לשמור בטבלה';
      say.textContent = /[א-ת]/.test(e.message) ? e.message : 'אין חיבור כרגע. נסו שוב.';
    }
  }

  /* ---- room ---- */
  step(name) { for (const s of ['r-new', 'r-wait', 'r-table']) $(`#${s}`).hidden = s !== name; }

  openRoom() {
    this.back = document.activeElement;
    $('#room').hidden = false;
    this.step('r-new');
    const joining = !!this.code;
    $('#r-t').textContent = joining ? 'הזמינו אתכם למרוץ' : 'מרוץ עם חברים';
    $('#r-sizes').hidden = joining;
    $('#r-go').textContent = joining ? 'נכנסים לחדר' : 'פותחים חדר';
    $('#r-go').disabled = false;
    $('#r-say').textContent = '';
    $('#r-name').value = this.game.saved.name || '';
    if (matchMedia('(pointer: fine)').matches) $('#r-name').focus({ preventScroll: true });
  }

  async create() {
    const name = cleanName($('#r-name').value);
    if (!name) { $('#r-say').textContent = 'צריך שם של 2 עד 14 אותיות, בלי קללות.'; $('#r-name').focus(); return; }
    this.game.saved.name = name;
    this.game.save();
    $('#r-go').disabled = true;
    $('#r-go').textContent = 'מתחברים...';
    $('#r-say').textContent = '';
    const room = new Room({ players: () => this.show(), go: (seed) => this.go(seed), moves: (m) => this.game.moves(m), table: () => this.show(), closed: () => this.lost('מי שפתח את החדר יצא, והמרוץ נסגר.') });
    this.room = room;
    try {
      if (this.code) await room.join(name, this.code);
      else await room.create(name, Number($('#r-new input[name=size]:checked').value));
      this.step('r-wait');
      this.show();
    } catch (e) {
      room.close();
      this.room = null;
      const why = { none: 'החדר הזה כבר סגור. אפשר לפתוח חדש.', full: 'החדר מלא.', running: 'המרוץ כבר התחיל. חכו לסיום ונסו שוב.' }[e.message];
      if (e.message === 'none') this.forget();
      this.openRoom();
      $('#r-say').textContent = why || 'החיבור לא הצליח. בדקו את הרשת ונסו שוב.';
    }
  }

  forget() { this.code = ''; history.replaceState(null, '', location.pathname); }

  get link() { return `${location.origin}/game?room=${this.room.code}`; }

  async invite() {
    const text = 'בואו להתחרות איתי במירוץ החיים';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'מירוץ החיים', text, url: this.link });
      else { await navigator.clipboard.writeText(this.link); $('#r-share').textContent = 'הקישור הועתק'; setTimeout(() => { $('#r-share').textContent = 'שליחת קישור לחברים'; }, 2500); }
    } catch { /* closed without sharing */ }
  }

  show() {
    const { room } = this;
    if (!room) return;
    this.game.rivals(room.players.filter((p) => p.i !== room.me));
    const racing = room.running && !this.game.finished();
    if (racing) return;
    if (room.done) this.game.halt();
    const dot = (p) => { const i = el('i'); i.style.background = COLOURS[p.i]; return i; };
    if (room.table.length || room.running) {
      this.step('r-table');
      $('#r-t').textContent = room.done ? (room.table[0]?.i === room.me ? 'ניצחתם!' : `${room.players.find((p) => p.i === room.table[0]?.i)?.name || 'מישהו'} במקום הראשון`) : 'מחכים לאחרונים';
      const wait = room.players.filter((p) => !room.table.some((r) => r.i === p.i)).map((p) => ({ i: p.i, time: undefined }));
      $('#r-rows').replaceChildren(...[...room.table, ...wait].map((r, n) => {
        const p = room.players.find((q) => q.i === r.i) || { i: r.i, name: 'יצא', wins: 0 };
        const li = el('li', p.i === room.me ? 'me' : '');
        li.append(el('b', '', r.time ? String(n + 1) : '·'), dot(p), el('span', 'who', p.name), el('small', '', p.wins ? `${p.wins === 1 ? 'ניצחון אחד' : `${p.wins} ניצחונות`}` : ''), el('em', '', r.time ? mmss(r.time) : r.time === null ? 'לא סיים' : 'עוד רץ'));
        return li;
      }));
      $('#r-again').hidden = !(room.host && room.done && room.players.length > 1);
      $('#r-more').textContent = room.done && !room.host ? 'מי שפתח את החדר יכול להתחיל מרוץ חוזר.' : room.done && room.players.length < 2 ? 'כולם יצאו מהחדר.' : '';
      $('#room').hidden = false;
      return;
    }
    if ($('#r-wait').hidden) return;
    $('#r-t').textContent = room.players.length < room.size ? 'מחכים לחברים' : 'כולם כאן';
    $('#r-code').textContent = room.code;
    $('#r-people').replaceChildren(...Array.from({ length: room.size }, (_, n) => {
      const p = room.players[n];
      const li = el('li', p ? (p.i === room.me ? 'me' : '') : 'empty');
      if (p) li.append(dot(p), el('span', 'who', p.name), el('small', '', p.i === 0 ? 'מארח/ת' : ''));
      else li.append(el('i'), el('span', 'who', 'מקום פנוי'));
      return li;
    }));
    $('#r-start').hidden = !room.host;
    $('#r-start').disabled = room.players.length < 2;
    $('#r-hint').textContent = room.host ? (room.players.length < 2 ? 'שלחו את הקישור. כשהחדר מתמלא, המרוץ מתחיל לבד.' : 'אפשר להתחיל עכשיו, או לחכות שהחדר יתמלא.') : 'המרוץ יתחיל כשהחדר יתמלא, או כשמי שפתח אותו יחליט.';
    if (room.host && room.players.length === room.size && !this.soon) this.soon = setTimeout(() => { this.soon = 0; if (room.open && room.players.length === room.size) room.start(); }, 1800);
  }

  go(seed) { $('#room').hidden = true; $('#board').hidden = true; this.game.race(seed); }

  lost(text) { this.room = null; this.forget(); this.game.leave(); this.openRoom(); $('#r-say').textContent = text; }

  leave() {
    clearTimeout(this.soon);
    this.soon = 0;
    this.room?.close();
    this.room = null;
    if (this.code) this.forget();
    $('#room').hidden = true;
    this.game.leave();
  }
}
