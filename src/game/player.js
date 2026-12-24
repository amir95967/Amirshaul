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

// Line drawings for the list: what is worn, and what a medal was given for.
const ART = {
  '': '<circle cx="12" cy="12" r="8.500" /><path d="M6 18L18 6" />',
  cap: '<path d="M4 15a8 8 0 0 1 16 0z" /><path d="M4 15H2.500M20 15c1.500.3 2 1 2 2-4 .8-8 .8-11-.5M12 7V5.500" />',
  shades: '<path d="M2.500 9h19M4 9c0 4.500 1.300 6.500 3.700 6.500S11 13.500 11 9M13 9c0 4.500 1 6.500 3.400 6.500S20 13.500 20 9" />',
  phones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3" /><path d="M4 14h3v6H5.500A1.500 1.500 0 0 1 4 18.500zM20 14h-3v6h1.500a1.500 1.500 0 0 0 1.500-1.500z" />',
  crown: '<path d="M4 18h16l1.500-10-5 3.500L12 5l-4.500 6.500-5-3.500z" />',
  first: '<path d="M6 21V4M6 5h11l-2.500 4L17 13H6" />',
  space: '<circle cx="12" cy="12" r="5" /><path d="M3 16c3 1 14-4 18-8.500" />',
  sea: '<path d="M2 9c3-3 5 3 10 0s7 3 10 0M2 16c3-3 5 3 10 0s7 3 10 0" />',
  future: '<path d="M4 21V9h6v12M10 21V3h7v18M17 21v-9h4v9M2 21h20" />',
  win: '<path d="M6 21V3h12v18M3 21h18M14 12v1" />',
  skills: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7" />',
  rich: '<circle cx="12" cy="12" r="8.500" /><path d="M12 7.500v9M9.500 9.500h5M9.500 14.500h5" />',
  close: '<path d="M4 5v14M20 5v14M8 12h8M10.500 9.500L8 12l2.500 2.500M13.500 9.500L16 12l-2.500 2.500" />',
  clean: '<path d="M12 3l7 3v6c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM8.500 12l2.500 2.500 4.500-5" />',
  pilot: '<path d="M12 2.500c3.500 3 4.500 7 4 11h-8c-.5-4 .5-8 4-11zM8 13.500L5.500 17l3 .5M16 13.500l2.500 3.500-3 .5M12 17v4" />',
  race: '<path d="M8 21h8M12 16v5M7 4h10v5a5 5 0 0 1-10 0z" />',
  days: '<path d="M4 6h16v14H4zM4 10.500h16M8.500 3.500v4M15.500 3.500v4M9 15.500l2 2 4-4" />',
  lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />',
};
const drawing = (id, cls = '') => { const t = document.createElement('template'); t.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ART[id]}</svg>`; return t.content.firstChild; };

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
    const li = (cls, id, a, b) => { const e = document.createElement('li'); e.className = cls; e.append(drawing(id)); const t = document.createElement('b'); t.textContent = a; const s = document.createElement('small'); s.textContent = b; e.append(t, s); return e; };
    if (what === 'medals') list.replaceChildren(...MEDALS.map((m) => li(this.saved.medals[m[0]] ? 'got' : '', m[0], m[1], m[2])));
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
      b.append(drawing(id), t, s);
      if (!mine) b.append(drawing('lock', 'lock'));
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
