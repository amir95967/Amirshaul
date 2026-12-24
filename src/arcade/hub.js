// The wall of games. The cards are written at build time (see wall.js); here each gets what this player did in it.
import { GAMES } from './list.js';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
for (const g of GAMES) {
  const tag = document.querySelector(`[data-id="${g.id}"] b`);
  if (!tag) continue;
  if (g.id === 'run') { const s = read('life-race'); if (s?.best) { tag.textContent = `השיא שלכם ${Number(s.best).toLocaleString('en-US')}`; tag.classList.add('mine'); } continue; }
  const s = read(`arcade-${g.id}`);
  if (!s?.open && !s?.best?.some?.((v) => v > 0)) continue;
  const stars = (s.stars || []).reduce((a, b) => a + (b || 0), 0);
  tag.textContent = s.open >= g.levels.length ? `${stars} כוכבים מתוך ${g.levels.length * 3}` : `אתם בשלב ${Math.min(g.levels.length, s.open + 1)}`;
  tag.classList.add('mine');
}
