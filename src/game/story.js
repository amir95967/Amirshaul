// The story the game tells. Facts are the ones already shown on www.amirshaul.online.
export const CHAPTERS = [
  {
    id: 'school', years: '2013–2019', title: 'תיכון הרצוג, חולון', short: 'תיכון', role: 'תעודת בגרות מלאה',
    speed: 12.5, hard: 0, lengths: [108, 78, 82, 86, 80],
    skills: ['בגרות מלאה'], ai: -1,
  },
  {
    id: 'army', years: '2020–2022', title: 'צה״ל', short: 'צה״ל', role: 'מנהל מערכות מידע ו‑SAP',
    speed: 14.5, hard: 0.3, lengths: [80, 84, 80, 78, 86, 82],
    skills: ['SAP', 'Active Directory', 'רשתות'], ai: -1,
  },
  {
    id: 'college', years: '2022–2024', title: 'מכללות אורט', short: 'אורט', role: 'הנדסאי תוכנה, Full Stack',
    speed: 16.5, hard: 0.5, lengths: [84, 86, 84, 88, 92, 86],
    skills: ['Full Stack', 'פיתוח תוכנה'], ai: 1,
  },
  {
    id: 'matrix', years: '2024–2025', title: 'Matrix', short: 'Matrix', role: 'IT Specialist ותמיכת סיסטם',
    speed: 18.3, hard: 0.7, lengths: [90, 92, 90, 94, 96, 92],
    skills: ['סיסטם', 'תמיכה טכנית', 'עבודה מרחוק'], ai: 1,
  },
  {
    id: 'kali', years: 'מ‑2025', title: 'קבוצת קלי', short: 'קלי', role: 'System Administrator',
    speed: 20, hard: 0.9, lengths: [96, 98, 96, 100, 96, 102, 98, 100],
    skills: ['Microsoft 365', 'Entra ID', 'Exchange', 'AWS', 'PowerShell'], ai: 2,
  },
  // The way out of the past: a pier at sunrise with a door at its end.
  { id: 'next', years: 'מחר', title: 'התפקיד הבא', short: 'הבא', role: '', speed: 19, hard: 0, lengths: [], door: 92, skills: [], ai: -1 },
  {
    id: 'space', years: 'שלב 2', title: 'חלל', short: 'חלל', role: 'כבידה חלשה. עוד קפיצה באוויר מפעילה סילון',
    speed: 18, hard: 0.8, lengths: [104, 100, 106, 102, 108, 100, 104, 108, 102, 106, 104, 110, 104, 100, 108, 106], door: 84, skills: [], ai: [4, 11], phys: { g: 21, j: 9.1, slide: 0.86, room: 1.14, jet: true },
  },
  {
    id: 'sea', years: 'שלב 3', title: 'מתחת למים', short: 'ים', role: 'שוחים: למעלה מעל, למטה מתחת',
    speed: 17.5, hard: 0.85, lengths: [102, 106, 100, 104, 108, 102, 106, 104, 110, 104, 102, 108, 104, 106, 100, 108], door: 84, skills: [], ai: [3, 10], phys: { g: 20, j: 8.9, slide: 0.95, room: 1.14 }, solid: true,
  },
  {
    id: 'future', years: 'שלב 4', title: 'עיר העתיד', short: 'עתיד', role: 'הכי מהר שאפשר',
    speed: 22, hard: 1, lengths: [108, 110, 106, 112, 108, 110, 106, 112, 114, 108, 112, 110, 106, 114, 110, 112], door: 96, skills: [], ai: [5, 12],
  },
];

// Four stages, one after another through a door.
export const STAGES = [
  { id: 'life', title: 'החיים שלי', short: 'החיים', text: 'מתיכון הרצוג ועד היום', from: 0, to: 5 },
  { id: 'space', title: 'חלל', short: 'חלל', text: 'ריחוף בין כוכבים', from: 6, to: 6 },
  { id: 'sea', title: 'מתחת למים', short: 'ים', text: 'שחייה בעיר שקועה', from: 7, to: 7 },
  { id: 'future', title: 'עיר העתיד', short: 'עתיד', text: 'הכי מהר שאפשר', from: 8, to: 8 },
];
export const stageOf = (ci) => STAGES.findIndex((s) => ci >= s.from && ci <= s.to);
const long = (c) => c.lengths.reduce((a, b) => a + b, 0) + (c.door || 0);
const stageLong = STAGES.map((s) => CHAPTERS.slice(s.from, s.to + 1).reduce((n, c) => n + long(c), 0));
// How far along the whole road: 1 for every stage behind, and a part of the present one.
export function along(ci, piece, d) {
  const st = stageOf(ci);
  const s = STAGES[st];
  let done = CHAPTERS.slice(s.from, ci).reduce((n, c) => n + long(c), 0);
  done += CHAPTERS[ci].lengths.slice(0, piece).reduce((a, b) => a + b, 0) + d;
  return st + Math.min(1, Math.max(0, done / stageLong[st]));
}

// The road of the day: the same one for everybody, changed at midnight in Israel.
export const today = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
export function seedOf(day) { let h = 2166136261; for (const c of `life-race ${day}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 1e9; }

export const TOTAL_SKILLS = CHAPTERS.reduce((n, c) => n + c.skills.length, 0);
// Goes up whenever the rules change, so that a page opened long ago does not send runs of another game.
export const RULES = 3;
