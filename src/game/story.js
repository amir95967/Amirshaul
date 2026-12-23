// The story the game tells. Facts are the ones already shown on www.amirshaul.online.
export const CHAPTERS = [
  {
    id: 'school', years: '2013–2019', title: 'תיכון הרצוג, חולון', short: 'תיכון', role: 'תעודת בגרות מלאה',
    speed: 12.5, hard: 0, lengths: [104, 74, 78],
    skills: ['בגרות מלאה'], ai: -1, shirt: '#ffffff', pants: '#2f5fb3', bag: '#e4442e',
    sky: '#ffc926', ground: '#f2ab16',
  },
  {
    id: 'army', years: '2020–2022', title: 'צה״ל', short: 'צה״ל', role: 'מנהל מערכות מידע ו‑SAP',
    speed: 14.5, hard: 0.3, lengths: [76, 84, 80, 78],
    skills: ['SAP', 'Active Directory', 'רשתות'], ai: -1, shirt: '#6b7339', pants: '#6b7339', bag: null,
    sky: '#cfe5e8', ground: '#dcb873',
  },
  {
    id: 'college', years: '2022–2024', title: 'מכללות אורט', short: 'אורט', role: 'הנדסאי תוכנה, Full Stack',
    speed: 16.5, hard: 0.5, lengths: [82, 86, 84, 88],
    skills: ['Full Stack', 'פיתוח תוכנה'], ai: 1, shirt: '#ff7a45', pants: '#2b3a55', bag: '#ffc926',
    sky: '#12424a', ground: '#0c2f35',
  },
  {
    id: 'matrix', years: '2024–2025', title: 'Matrix', short: 'Matrix', role: 'IT Specialist ותמיכת סיסטם',
    speed: 18.3, hard: 0.7, lengths: [88, 92, 90, 94],
    skills: ['סיסטם', 'תמיכה טכנית', 'עבודה מרחוק'], ai: 1, shirt: '#bcdcf5', pants: '#23272e', bag: null,
    sky: '#8ccbf2', ground: '#5fa9d8',
  },
  {
    id: 'kali', years: 'מ‑2025', title: 'קבוצת קלי', short: 'קלי', role: 'System Administrator',
    speed: 20, hard: 0.9, lengths: [94, 98, 96, 100, 96],
    skills: ['Microsoft 365', 'Entra ID', 'Exchange', 'AWS', 'PowerShell'], ai: 2, shirt: '#2a2a30', pants: '#3a4452', bag: null,
    sky: '#12161b', ground: '#0b0e12',
  },
];

export const FINALE = {
  id: 'next', years: 'מחר', title: 'התפקיד הבא', short: 'הבא', role: '', speed: 19,
  sky: '#ffc926', ground: '#f7b80f', shirt: '#2a2a30', pants: '#3a4452', bag: null,
};

export const TOTAL_SKILLS = CHAPTERS.reduce((n, c) => n + c.skills.length, 0);
