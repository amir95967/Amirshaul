// The cards of the page with all the games, as text: used when the page is built.
import { GAMES } from './list.js';

const ORDER = ['run', 'drive', 'bowl', 'pool', 'golf', 'hoops', 'penalty', 'dark', 'ski', 'wing'];
const WIDE = new Set(['run', 'dark']);
export const wall = () => ORDER.map((id, n) => {
  const g = GAMES.find((x) => x.id === id);
  return `<a class="game${WIDE.has(id) ? ' wide' : ''}" data-id="${id}" href="${g.path || `/games/${id}`}"><img src="/race/3/card-${id}.webp" alt="" width="900" height="570" ${n < 5 ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'} /><b>${g.kind}</b><h2>${g.title}</h2><p>${g.line}</p><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></i></a>`;
}).join('\n      ');
