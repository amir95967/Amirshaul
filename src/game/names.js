// What may be written as a name: letters of any language, digits and a little punctuation.
const BAD = ['זונה', 'שרמוט', 'כוס אמ', 'כוסאמ', 'כוסית', 'מניאק', 'קוקסינל', 'מזדיין', 'לזיין', 'זין', 'תזדיינ', 'בן זונ', 'נאצי', 'היטלר', 'מוות ל', 'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'whore', 'hitler', 'nazi', 'dick', 'porn', 'sex', 'שארמוט', 'קאקי', 'חרא', 'מפגר'];
const plain = (s) => s.toLowerCase().replace(/[\s'"\-._]/g, '').replace(/ם/g, 'מ').replace(/ן/g, 'נ').replace(/ץ/g, 'צ').replace(/ף/g, 'פ').replace(/ך/g, 'כ').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/(.)\1{2,}/g, '$1$1');
const bad = BAD.map(plain);

export function cleanName(v) {
  if (typeof v !== 'string') return '';
  const s = [...v.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} '"\-._]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim();
  if ([...s].length < 2 || !/[\p{L}\p{N}]/u.test(s)) return '';
  const p = plain(s);
  // Short words only count when they are the whole name, so that innocent names pass.
  return bad.some((w) => (w.length < 4 ? p === w : p.includes(w))) ? '' : s;
}

// Names Amir asked to take off the table.
export const HIDDEN = ['בדיקה'];
