// What a player gathers from run to run: a rank, medals, and things to wear. Kept in the browser.
import { TOTAL_SKILLS } from './story.js';

const $ = (s) => document.querySelector(s);
export const RANKS = [[0, 'מתמחה'], [4000, 'תומך טכני'], [12000, 'טכנאי'], [30000, 'סיסטם'], [60000, 'סיסטם בכיר'], [110000, 'ארכיטקט ענן'], [200000, 'CTO'], [400000, 'אגדה']];

export const MEDALS = [
  ['first', 'צעד ראשון', 'לסיים ריצה אחת'],
  ['space', 'מעבר לאטמוספרה', 'להגיע לחלל'],
  ['sea', 'צלילה ראשונה', 'להגיע אל מתחת למים'],
  ['future', 'קפיצה לעתיד', 'להגיע לעיר העתיד'],
  ['win', 'התפקיד הבא', 'לסיים את כל ארבעת השלבים'],
  ['skills', 'קורות חיים מלאים', `לאסוף את כל ${TOTAL_SKILLS} הכישורים בריצה אחת`],
  ['rich', 'קופה מלאה', 'לאסוף 600 מטבעות בריצה אחת'],
  ['close', 'על המילימטר', 'חמש כמעט־נגיעות ברצף'],
  ['clean', 'בלי שריטה', 'לעבור שלב שלם בלי להיתקל'],
  ['pilot', 'טייס', 'להפעיל סילון 10 פעמים בריצה אחת'],
  ['race', 'ראשונים', 'לנצח משחק בקבוצה'],
  ['days', 'קבועים', 'לרוץ במסלול היום בשלושה ימים שונים'],
];

// name, what opens it
export const WEAR = [
  ['', 'בלי כלום', () => true, ''],
  ['cap', 'כובע מצחייה', (p) => p.rank >= 1, `דרגת ${RANKS[1][1]}`],
  ['shades', 'משקפי שמש', (p) => p.rank >= 2, `דרגת ${RANKS[2][1]}`],
  ['phones', 'אוזניות', (p) => p.rank >= 3, `דרגת ${RANKS[3][1]}`],
  ['crown', 'כתר', (p) => p.saved.medals.win || p.saved.medals.race, 'לסיים את המשחק או לנצח קבוצה'],
];

export class Player {
  // on: { toast(html), hat(name), sound() }
  constructor(saved, save, on) {
    this.saved = saved;
    this.save = save;
    this.on = on;
    if (!saved.medals || typeof saved.medals !== 'object') saved.medals = {};
    if (!Array.isArray(saved.days)) saved.days = [];
    saved.xp = Number(saved.xp) || 0;
    $('#medals').addEventListener('click', () => this.open('medals'));
    $('#closet').addEventListener('click', () => this.open('closet'));
    $('#l-shut').addEventListener('click', () => this.shut());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#locker').hidden) this.shut(); });
    if (!this.owns(saved.hat)) saved.hat = '';
    this.draw();
  }

  get rank() { let i = 0; while (i + 1 < RANKS.length && this.saved.xp >= RANKS[i + 1][0]) i += 1; return i; }

  owns(hat) { return !!WEAR.find((w) => w[0] === (hat || ''))?.[2](this); }

  medal(id) {
    if (this.saved.medals[id]) return;
    const had = WEAR.filter((w) => w[2](this)).length;
    this.saved.medals[id] = 1;
    this.save();
    const m = MEDALS.find((q) => q[0] === id);
    this.on.toast(`הישג חדש<b>${m[1]}</b><span>${WEAR.filter((w) => w[2](this)).length > had ? 'נפתח פריט חדש בארון' : m[2]}</span>`);
    this.on.sound();
    this.draw();
  }

  // Points of every run add up to a rank.
  earn(points) {
    const was = this.rank;
    this.saved.xp += Math.max(0, Math.round(points));
    this.save();
    this.draw();
    if (this.rank > was) { const gift = WEAR.find((w) => w[3] === `דרגת ${RANKS[this.rank][1]}`); this.on.toast(`עליתם דרגה<b>${RANKS[this.rank][1]}</b><span>${gift ? `נפתח בארון: ${gift[1]}` : ''}</span>`); this.on.sound(); }
  }

  day(d) { if (!this.saved.days.includes(d)) { this.saved.days = [...this.saved.days, d].slice(-10); this.save(); } if (this.saved.days.length >= 3) this.medal('days'); }

  draw() {
    const { rank } = this;
    const next = RANKS[rank + 1];
    const from = RANKS[rank][0];
    $('#rank').textContent = RANKS[rank][1];
    $('#medals i b').style.transform = `scaleX(${next ? Math.min(1, (this.saved.xp - from) / (next[0] - from)) : 1})`;
    const got = MEDALS.filter((m) => this.saved.medals[m[0]]).length;
    $('#rank-to').textContent = `${got} מתוך ${MEDALS.length} הישגים`;
  }

  open(what) {
    this.back = document.activeElement;
    this.what = what;
    $('#l-t').textContent = what === 'medals' ? 'הישגים' : 'הארון';
    const { rank } = this;
    const next = RANKS[rank + 1];
    $('#l-p').textContent = what === 'medals' ? (next ? `הדרגה שלכם: ${RANKS[rank][1]}. עוד ${(next[0] - this.saved.xp).toLocaleString('en-US')} נקודות ל${next[1]}.` : `הדרגה שלכם: ${RANKS[rank][1]}. אין גבוה מזה.`) : 'מה אמיר ילבש בריצה הבאה? בחלל ובים הוא עם קסדה או מסכה.';
    const list = $('#l-list');
    list.className = what;
    const li = (cls, a, b) => { const e = document.createElement('li'); e.className = cls; const t = document.createElement('b'); t.textContent = a; const s = document.createElement('small'); s.textContent = b; e.append(t, s); return e; };
    if (what === 'medals') list.replaceChildren(...MEDALS.map((m) => li(this.saved.medals[m[0]] ? 'got' : '', m[1], m[2])));
    else list.replaceChildren(...WEAR.map(([id, name, , how]) => {
      const e = document.createElement('li');
      const b = document.createElement('button');
      const mine = this.owns(id);
      b.type = 'button';
      b.disabled = !mine;
      b.setAttribute('aria-pressed', String((this.saved.hat || '') === id));
      const t = document.createElement('b');
      t.textContent = name;
      const s = document.createElement('small');
      s.textContent = mine ? ((this.saved.hat || '') === id ? 'עליו עכשיו' : 'ללבוש') : `נפתח: ${how}`;
      b.append(t, s);
      b.addEventListener('click', () => { this.saved.hat = id; this.save(); this.on.hat(id); this.open('closet'); $('#l-list button[aria-pressed=true]')?.focus({ preventScroll: true }); });
      e.append(b);
      return e;
    }));
    document.body.dataset.card = what;
    $('#locker').hidden = false;
    if (!$('#locker').contains(document.activeElement)) $('#l-shut').focus({ preventScroll: true });
  }

  shut() { $('#locker').hidden = true; delete document.body.dataset.card; $(this.what === 'closet' ? '#closet' : '#medals').focus({ preventScroll: true }); }
}
