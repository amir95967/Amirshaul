// Looks after the picture: how much of it this machine can carry, and what to do when the browser takes it away.
// A browser drops the 3D picture of a page when the graphics chip runs out of room, as with several of these
// pages open side by side. The page then stays white. Here it is covered at once, brought back, or loaded again lighter.
const KEY = 'games-light';
const read = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return 0; } };
const write = (n) => { try { sessionStorage.setItem(KEY, String(n)); } catch { /* private mode */ } };

// How many other pages with a game are open in this browser.
let line = null;
export function neighbours() {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(0);
  const me = Math.random().toString(36).slice(2);
  const seen = new Set();
  line = new BroadcastChannel('amir-games');
  line.onmessage = ({ data }) => { if (!data || data.from === me) return; if (data.ask) line.postMessage({ from: me, to: data.from }); else if (data.to === me) seen.add(data.from); };
  line.postMessage({ from: me, ask: true });
  return new Promise((ok) => { setTimeout(() => ok(seen.size), 130); });
}

// want: 0 light, 1 middle, 2 everything. fixed: chosen in the address, for tests.
export async function carry(want, fixed) {
  const near = await neighbours();
  return fixed ? want : Math.max(0, want - Math.min(2, read()) - (near > 2 ? 2 : near ? 1 : 0));
}

// poster: a picture to show meanwhile; hold(): stop what is going on; back(): the picture is here again;
// anew(): makes another, lighter picture in the same page, so that the game itself goes on; throws when it cannot
export function guard(view, { poster, hold, back, anew }) {
  let cover = null;
  let timer = 0;
  let left = false; // another picture has taken over
  const show = (text) => {
    if (!cover) {
      cover = document.createElement('div');
      cover.id = 'lost';
      cover.setAttribute('role', 'status');
      cover.append(document.createElement('p'));
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'לטעון עכשיו';
      b.addEventListener('click', () => location.reload());
      cover.append(b);
      if (poster) cover.style.backgroundImage = `linear-gradient(rgb(10 11 14 / .55), rgb(10 11 14 / .55)), url(${poster})`;
      view.after(cover);
    }
    cover.firstChild.textContent = text;
    cover.hidden = false;
    view.style.visibility = 'hidden';
  };
  view.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (left) return;
    const times = read() + 1;
    write(times);
    hold?.();
    show('הדפדפן כיבה לרגע את התמונה. מחזירים אותה...');
    clearTimeout(timer);
    // Not back by itself: the page loads again, lighter, and returns to the same room.
    timer = setTimeout(async () => {
      if (anew) {
        show('מציירים את התמונה מחדש...');
        await new Promise((ok) => { setTimeout(ok, 60); });
        try { left = true; await anew(); view.style.visibility = ''; view.style.opacity = '0'; cover.hidden = true; return; } catch { left = false; }
      }
      // Again and again: loading once more by itself would never end.
      if (times > 3) { show('הדפדפן לא מצליח להחזיק את התמונה. סגרו כמה לשוניות של משחקים, ואז לחצו.'); return; }
      show('טוענים מחדש בגרסה קלה יותר...'); setTimeout(() => location.reload(), 700);
    }, 2600);
  });
  view.addEventListener('webglcontextrestored', () => {
    if (left) return;
    clearTimeout(timer);
    view.style.visibility = '';
    if (cover) cover.hidden = true;
    back?.();
  });
}

// A second canvas under the first. The first one stays, invisible, because it is the one that feels the fingers.
export function under(view) {
  const c = document.createElement('canvas');
  c.className = 'second';
  c.setAttribute('aria-hidden', 'true');
  view.before(c);
  return c;
}
