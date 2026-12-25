// The screens around the run: the table of scores, writing a name, and the race room.
import { cleanName } from './names.js';
import { Door, Room, SAYS, newCode, readCode } from './room.js';
import { CHAPTERS, RULES, STAGES, stageOf } from './story.js';
import { dropSeat, freeSeat, keepSeat, lastSeat, seatOf } from './seat.js';

const $ = (s) => document.querySelector(s);
// How far somebody got, in a word or two.
const reached = (c) => (c === 5 ? 'סיים שלב 1' : c > 5 ? `עד ${STAGES[stageOf(c)].title}` : `עד ${CHAPTERS[c]?.short || ''}`);
// A colour belongs to a player for as long as the room lives. COLOURS goes by the place in the present race.
export const PALETTE = ['#ffc21a', '#4aa8ff', '#ff6a4d', '#56d68c'];
export const COLOURS = [...PALETTE];
const dye = (c) => [...c, ...[0, 1, 2, 3].filter((x) => !c.includes(x))].forEach((s, i) => { COLOURS[i] = PALETTE[s]; });
export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class Social {
  // game: { saved, save, race(seed), leave(), rivals(list), watch(), said(who, what), won() }
  constructor(game) {
    this.game = game;
    if (!game.saved.id) { game.saved.id = crypto.randomUUID?.() || String(Math.random()).slice(2); game.save(); }
    $('#table').addEventListener('click', () => this.openBoard());
    $('#b-all').addEventListener('click', () => this.openBoard());
    $('#b-day').addEventListener('click', () => this.openBoard(null, true));
    document.querySelectorAll('.shut').forEach((b) => b.addEventListener('click', () => this.shut()));
    document.querySelectorAll('form.name').forEach((f) => f.addEventListener('submit', (e) => { e.preventDefault(); this.submit(f); }));
    document.querySelectorAll('.see').forEach((b) => b.addEventListener('click', () => this.openBoard(null, !!this.day)));
    $('#friends').addEventListener('click', () => this.openRoom());
    $('#r-new').addEventListener('submit', (e) => { e.preventDefault(); this.create(); });
    $('#r-have').addEventListener('click', () => { this.step('r-join'); $('#r-no').textContent = ''; $('#r-key').focus({ preventScroll: true }); });
    $('#r-back').addEventListener('click', () => this.openRoom());
    $('#r-join').addEventListener('submit', (e) => { e.preventDefault(); const code = readCode($('#r-key').value); if (!code) { $('#r-no').textContent = 'קוד חדר הוא ספרה וחמש אותיות, למשל 2ABCDE.'; return; } this.code = code; this.openRoom(); });
    document.querySelectorAll('.says').forEach((box) => box.replaceChildren(...SAYS.map((t, i) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', () => this.room?.say(i)); return b; })));
    $('#r-start').addEventListener('click', () => this.room?.start());
    $('#r-share').addEventListener('click', () => this.invite());
    document.querySelectorAll('#r-stage input').forEach((q, i) => q.addEventListener('change', () => this.room?.choose({ stage: i })));
    $('#r-copy').addEventListener('click', () => this.copy());
    $('#r-again').addEventListener('click', () => { if (!this.room) return; if (this.room.ready.length < 2) this.invite($('#r-again')); else this.room.start(); });
    $('#r-leave').addEventListener('click', () => this.leave());
    addEventListener('pagehide', () => { this.was = !!this.room; this.room?.close(); });
    // Brought back whole by the browser, but the room has been left meanwhile: come in again.
    addEventListener('pageshow', (e) => { if (e.persisted && this.was) location.reload(); });
    this.code = readCode(new URLSearchParams(location.search).get('room'));
  }

  shut() { if (!$('#board').hidden) $('#board').hidden = true; else if (!$('#room').hidden) this.leave(); this.back?.focus?.(); }

  // Escape closes what can be opened again. A room is left only by its own button: others are in it.
  escape() { if (!$('#board').hidden || !$('#r-new').hidden || !$('#r-join').hidden) this.shut(); }

  /* ---- scores ---- */
  async openBoard(mine, day = false) {
    if ($('#board').hidden) this.back = document.activeElement;
    $('#board').hidden = false;
    $('#b-all').setAttribute('aria-pressed', String(!day));
    $('#b-day').setAttribute('aria-pressed', String(day));
    const turn = (this.turn = {});
    $('#board .shut').focus({ preventScroll: true });
    if (mine) { this.fill(mine.list, mine); return; }
    const list = $('#board ol');
    list.replaceChildren(el('li', 'note', 'טוען...'));
    try {
      const r = await fetch(day ? '/api/scores?day=1' : '/api/scores');
      const d = await r.json();
      if (this.turn !== turn) return;
      if (!r.ok) throw new Error(d.error);
      this.fill(d.list, { ...d, day });
    } catch { if (this.turn === turn) list.replaceChildren(el('li', 'note', 'הטבלה לא זמינה כרגע. נסו שוב בעוד רגע.')); }
  }

  fill(rows, more = {}) {
    const list = $('#board ol');
    if (!rows?.length) { list.replaceChildren(el('li', 'note', more.day ? 'עוד אף אחד לא רץ היום. מי שיהיה ראשון, כולם ירוצו מול הרוח שלו.' : 'עוד אין כאן אף אחד. הריצה הראשונה שלכם פותחת את הטבלה.')); $('#b-sum').textContent = ''; return; }
    list.replaceChildren(...rows.map((r, i) => {
      const li = el('li', more.place === i + 1 ? 'me' : '');
      li.append(el('b', '', String(i + 1)), el('span', 'who', r.n), el('small', '', r.w ? 'סיים הכול' : reached(r.c)), el('em', '', Number(r.s).toLocaleString('en-US')));
      return li;
    }));
    $('#b-sum').textContent = more.place > rows.length ? `אתם במקום ${more.place} מתוך ${more.all}.` : more.all > rows.length ? `${more.all} שחקנים בטבלה.` : more.day ? 'המסלול מתחלף בחצות.' : '';
    list.querySelector('.me')?.scrollIntoView({ block: 'nearest' });
  }

  // Shows the name box under a finished run. legs is everything the server needs to play it again.
  offer(card, legs, { start = 0, day = '' } = {}) {
    const f = $(`${card} form.name`);
    this.legs = legs;
    this.start = start;
    this.day = day;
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
    if (!name) { say.textContent = 'צריך שם של 2 עד 14 אותיות, בלי קללות.'; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
    input.removeAttribute('aria-invalid');
    input.value = name;
    this.game.saved.name = name;
    this.game.save();
    button.disabled = true;
    button.textContent = 'שומר...';
    say.textContent = '';
    try {
      const r = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, id: this.game.saved.id, legs: this.legs, start: this.start, rules: RULES, ...(this.day ? { day: this.day } : {}) }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      this.answer = d.score;
      button.textContent = 'נשמר';
      f.classList.add('done');
      say.textContent = d.better ? `מקום ${d.place} מתוך ${d.all}.` : `השיא שלכם נשאר ${d.best.toLocaleString('en-US')}, במקום ${d.place}.`;
      this.openBoard(d, !!this.day);
    } catch (e) {
      button.disabled = false;
      button.textContent = 'לשמור בטבלה';
      say.textContent = /[א-ת]/.test(e.message) ? e.message : 'אין חיבור כרגע. נסו שוב.';
    }
  }

  /* ---- room ---- */
  step(name) { this.drawn = ''; for (const s of ['r-new', 'r-join', 'r-wait', 'r-table']) $(`#${s}`).hidden = s !== name; }

  openRoom() {
    this.back = document.activeElement;
    $('#room').hidden = false;
    this.step('r-new');
    const joining = !!this.code;
    $('#r-t').textContent = joining ? 'הזמינו אתכם למרוץ' : 'משחק בקבוצה';
    $('#r-sizes').hidden = joining;
    $('#r-have').hidden = joining;
    $('#r-go').textContent = joining ? 'נכנסים לחדר' : 'פותחים חדר';
    $('#r-go').disabled = false;
    $('#r-say').textContent = '';
    $('#r-name').value = joining ? this.nick || '' : this.nick || this.game.saved.nick || '';
    $('#r-name').removeAttribute('aria-invalid');
    this.door?.close();
    this.door = null;
    if (joining) {
      // The room is heard already here, so that everybody knows the link works.
      const say = $('#r-say');
      const t0 = Date.now();
      this.inside = [];
      this.door = new Door(this.code, { id: this.before(this.code).id, change: (names, up) => { this.inside = names; if (!this.door || $('#r-go').disabled) return; say.textContent = names.length ? `בחדר: ${names.join(', ')}. מחכים רק לכם.` : !up ? 'מתחברים לחדר...' : Date.now() - t0 > 7000 ? 'החיבור תקין, אבל המארח לא בחדר כרגע. אפשר להיכנס ולחכות לו.' : 'מחפשים את החדר...'; } });
    }
    if (joining) freeSeat('', this.code).then((s) => { if (s && !$('#r-name').value) $('#r-name').value = s.name; }).catch(() => {});
    if (matchMedia('(pointer: fine)').matches) $('#r-name').focus({ preventScroll: true });
  }

  async create() {
    const typed = $('#r-name').value.trim();
    // Nobody is stopped by an empty box: he gets a name by his place.
    const name = typed ? cleanName(typed) : this.code ? `שחקן ${Math.min(4, (this.inside?.length || 1) + 1)}` : 'המארח';
    if (!name) { $('#r-say').textContent = 'צריך שם של 2 עד 14 אותיות, בלי קללות.'; $('#r-name').setAttribute('aria-invalid', 'true'); $('#r-name').focus(); return; }
    $('#r-name').removeAttribute('aria-invalid');
    if (typed) { this.nick = name; this.game.saved.nick = name; this.game.save(); }
    $('#r-go').disabled = true;
    $('#r-go').textContent = 'מתחברים...';
    $('#r-say').textContent = '';
    const code = this.code || newCode($('#r-new input[name=size]:checked').value);
    const room = new Room({ change: () => this.show(), go: (race, wait) => this.go(race, wait), moves: (m) => this.game.moves(m), closed: (why) => this.lost({ full: 'החדר מלא.', kicked: 'המארח הוציא אתכם מהחדר.', shut: 'המארח סגר את החדר.' }[why]), away: () => this.game.away?.() ?? document.hidden, news: (t) => this.game.news(t), full: () => { $('#r-say').textContent = 'החדר מלא כרגע. בודקים אם מישהו התנתק...'; }, says: (who, what) => this.game.said(who, what) });
    this.room = room;
    const same = this.door?.id;
    this.door?.close();
    this.door = null;
    try {
      await room.enter(name, code, { ...(same ? { id: same } : {}), ...(this.code ? await seatOf('', code, typed && name) : { first: true }) });
      this.code = code;
      this.remember();
      this.address(code);
      this.step('r-wait');
      this.show();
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
  before(code) { return lastSeat('', code); }

  remember() { const { room } = this; keepSeat('', room.code, { id: room.id, since: room.since, wins: room.wins, name: room.name, c: room.slot }); }

  // Called once the game is ready to be played.
  arrive() {
    if (!this.code) return;
    this.openRoom();
    if (this.before(this.code).id && cleanName(this.before(this.code).name)) { this.nick = this.before(this.code).name; $('#r-name').value = this.nick; this.create(); }
  }

  forget() { dropSeat('', this.code); this.code = ''; this.address(''); }

  // The room is part of the page's address, so loading it again leads back to the same room.
  address(code) { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u); }

  get link() { return `${location.origin}/game?room=${this.room.code}`; }

  async invite(b = $('#r-share')) {
    const text = 'בואו להתחרות איתי במירוץ החיים';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'מירוץ החיים', text, url: this.link });
      else { await navigator.clipboard.writeText(this.link); b.textContent = 'הקישור הועתק'; setTimeout(() => { b.textContent = 'שליחת קישור לחברים'; }, 2500); }
    } catch { /* closed without sharing */ }
  }

  async copy() {
    const b = $('#r-copy');
    try { await navigator.clipboard.writeText(this.room.code); b.textContent = 'הועתק'; } catch {
      // Without permission to copy, the code is at least marked and ready for it.
      const r = document.createRange();
      r.selectNodeContents($('#r-code'));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      b.textContent = 'הקוד מסומן';
    }
    setTimeout(() => { b.textContent = 'העתקה'; }, 2500);
  }

  show() {
    const { room } = this;
    if (!room?.id || !room.open) return;
    const all = room.players;
    const { race } = room;
    this.game.rivals(all.filter((p) => p.i !== room.me && !p.fresh));
    this.game.alone?.(room.racing && room.deaf);
    if (room.racing && !this.game.finished()) return;
    if (race?.done) this.game.halt(race.table[0]?.id === room.id);
    // Out of the race, or home first: the others can be watched until they are done as well.
    else if (race && this.game.watch()) { $('#room').hidden = true; return; }
    const dot = (p) => { const i = el('i'); i.style.background = PALETTE[p.c] || COLOURS[p.i]; return i; };
    const button = (id, on, off) => { $(id).hidden = !on; $(id).disabled = !!off; };
    if (Date.now() - (this.kept || 0) > 5000) { this.kept = Date.now(); this.remember(); }
    const boss = all.find((p) => p.host)?.name || '';
    const here = room.ready.length;
    if (race) {
      const { table, done, m, names } = race;
      this.step('r-table');
      this.remember();
      const won = race.won || [];
      const mine = won.some((q) => q.id === room.id);
      $('#r-t').textContent = !done ? 'מחכים לאחרונים' : !won.length ? 'אף אחד לא רץ הפעם' : won.length > 1 ? (mine ? 'תיקו, גם אתם ראשונים' : `תיקו: ${won.map((q) => names[q.i]).join(' ו־')}`) : mine ? 'ניצחתם!' : `${names[won[0].i]} במקום הראשון`;
      const wait = m.map((id, i) => ({ id, i })).filter((r) => !table.some((q) => q.id === r.id));
      $('#r-rows').replaceChildren(...[...table, ...wait].map((r) => {
        const li = el('li', r.id === room.id ? 'me' : '');
        const w = all.find((p) => p.id === r.id)?.wins || 0;
        li.append(el('b', '', done || r.in ? String(r.n) : '·'), dot({ c: race.c[r.i] }), el('span', 'who', names[r.i]), el('small', '', done && !r.in ? (r.left ? 'התנתק' : 'לא הספיק') : (done || r.in) && !r.did ? 'לא זז' : w ? (w === 1 ? 'ניצחון אחד' : `${w} ניצחונות`) : ''), el('em', '', r.time ? mmss(r.time) : done || r.in ? `${Math.round(r.dist || 0).toLocaleString('en-US')} מ׳` : 'עוד רץ'));
        return li;
      }));
      button('#r-again', done, room.late);
      if (!/הועתק/.test($('#r-again').textContent)) $('#r-again').textContent = here < 2 ? 'שליחת קישור לחברים' : race.rest > 0 ? `מרוץ חוזר (${race.rest})` : 'מרוץ חוזר';
      const level = won.length > 1 ? `אותו מרחק בדיוק, ${Math.round(won[0].dist).toLocaleString('en-US')} מ׳, ולכן כולם במקום הראשון. ` : '';
      const fresh = room.news && Date.now() - room.news.at < 9000 ? `${room.news.text} ` : '';
      $('#r-more').textContent = !done ? fresh : fresh + level + (race.missed ? 'החיבור שלכם נפל באמצע, והמרוץ נגמר בינתיים.' : race.cut ? 'החיבור לחברים נפל, אז המרוץ נסגר כאן. התוצאה אצלם יכולה להיות אחרת.' : room.late ? 'החברים כבר במרוץ הבא. תיכנסו לסיבוב שאחריו.' : here < 2 ? `נשארתם לבד בחדר. קוד החדר: ${room.code}.` : race.stay ? 'כל אחד יכול להתחיל את המרוץ הבא.' : 'המרוץ הבא מתחיל לבד. כל אחד יכול להתחיל אותו כבר עכשיו.');
      $('#room').hidden = false;
      return;
    }
    if ($('#r-wait').hidden) return;
    const { old, hosting, waiting } = room;
    $('#r-t').textContent = room.late ? 'הם באמצע מרוץ' : `${here} מתוך ${room.size} בחדר`;
    $('#r-code').textContent = room.code;
    // Drawn again only when something has changed: a button must not vanish under a finger.
    const key = JSON.stringify([all.map((q) => [q.id, q.name, q.host, q.here, q.away, q.busy]), hosting, room.size]);
    if (key !== this.drawn) $('#r-people').replaceChildren(...Array.from({ length: room.size }, (_, n) => {
      const p = all[n];
      const li = el('li', p ? (p.id === room.id ? 'me' : p.here ? '' : 'empty') : 'empty');
      if (!p) { li.append(el('i'), el('span', 'who', 'מקום פנוי')); return li; }
      li.append(dot(p), el('span', 'who', p.name), el('small', '', [p.host ? 'מארח' : '', p.id === room.id ? 'אתם' : !p.here ? 'לא מחובר כרגע' : p.busy ? 'במרוץ' : p.away ? 'בחלון אחר' : p.host ? '' : 'מוכן'].filter(Boolean).join(' · ')));
      if (hosting && p.id !== room.id) { const b = el('button', 'kick', 'הוצאה'); b.type = 'button'; b.setAttribute('aria-label', `להוציא את ${p.name} מהחדר`); b.addEventListener('click', () => room.kick(p.id)); li.append(b); }
      return li;
    }));
    this.drawn = key;
    const at = Math.min(STAGES.length - 1, Math.max(0, Math.round(Number(room.option.stage) || 0)));
    $('#r-stage').hidden = !hosting;
    document.querySelectorAll('#r-stage input').forEach((q, i) => { q.checked = i === at; });
    button('#r-start', room.free, here < 2 || room.late);
    button('#r-share', all.length < room.size);
    $('#r-start').textContent = here < 2 ? 'מתחילים (צריך עוד אחד)' : here < room.size ? `מתחילים עם ${here}` : 'מתחילים';
    $('#r-wait .shut').textContent = hosting ? 'סגירת החדר' : 'יציאה';
    $('#r-hint').textContent = !room.up ? 'מתחברים מחדש...' : old ? `אצל ${old} פתוחה גרסה ישנה של המשחק. צריך לרענן שם את הדף.` : room.late ? 'יש עכשיו מרוץ בחדר. תיכנסו לסיבוב הבא.' : room.flat && here < room.size ? 'מישהו פתח את הקישור בדפדפן בלי תמיכה בתלת־ממד, ולכן הוא לא יכול להיכנס. שינסה בכרום, בספארי או באדג׳.' : waiting && here < room.size ? waiting === 1 ? 'מישהו פתח את הקישור ועוד לא לחץ על ״נכנסים לחדר״.' : `${waiting} פתחו את הקישור ועוד לא לחצו על ״נכנסים לחדר״.` : hosting ? (here > 1 ? 'אתם המארחים. המרוץ מתחיל כשתלחצו.' : Date.now() - room.since > 60000 ? 'החיבור שלכם תקין, ועוד אף אחד לא פתח את הקישור. החדר נשאר פתוח.' : 'שלחו את הקישור. אפשר לעבור לוואטסאפ ולחזור, החדר נשאר פתוח.') : `מחכים ש${boss} יתחיל. מתחילים מ${STAGES[at].title}.`;
  }

  go(race, wait) { dye(race.c); $('#room').hidden = true; $('#board').hidden = true; this.game.race(race, wait); }

  lost(text) { this.room = null; this.forget(); this.game.leave(); this.openRoom(); $('#r-say').textContent = text; }

  leave() {
    // While waiting, the host closes the room for everybody; later on the next one takes over.
    if (this.room?.hosting && !this.room.race) this.room.shut(); else this.room?.close();
    this.room = null;
    this.door?.close();
    this.door = null;
    if (this.code) this.forget();
    $('#room').hidden = true;
    this.game.leave();
  }
}
