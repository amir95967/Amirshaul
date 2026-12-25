// Which player this page is in a room. A page that loads again is the same player as before, and so is a new tab
// after the old one was closed or crashed. Two pages open at the same time are never the same player:
// each holds on to its own place for as long as it lives.
const KEEP = 40 * 60000;
const grip = new Map(); // id -> let go
const file = (road, code) => `seat:${road}${code}`;
const read = (box, key) => { try { return JSON.parse(box.getItem(key)); } catch { return null; } };
const write = (box, key, v) => { try { if (v) box.setItem(key, JSON.stringify(v)); else box.removeItem(key); } catch { /* private mode */ } };
const store = (name) => { try { return window[name]; } catch { return null; } };
const all = (road, code) => (read(store('localStorage'), file(road, code)) || []).filter((s) => s?.id && Date.now() - s.at < KEEP);

// true: ours from now on; false: another page has it; null: this browser cannot tell
function take(id) {
  if (grip.has(id)) return Promise.resolve(true);
  if (!navigator.locks) return Promise.resolve(null);
  return new Promise((ok) => {
    navigator.locks.request(`seat-${id}`, { ifAvailable: true }, (lock) => {
      if (!lock) { ok(false); return undefined; }
      return new Promise((go) => { grip.set(id, go); ok(true); });
    }).catch(() => ok(null));
  });
}

// What this very tab was, if it had to load again.
export const lastSeat = (road, code) => read(store('sessionStorage'), file(road, code)) || {};

// A place in this room that was left without a goodbye in this browser, and that nobody holds now.
export async function freeSeat(road, code, name) {
  if (!navigator.locks) return null;
  const held = new Set(((await navigator.locks.query().catch(() => null))?.held || []).map((l) => l.name));
  return all(road, code).filter((s) => (!name || s.name === name) && !held.has(`seat-${s.id}`)).sort((a, b) => b.at - a.at)[0] || null;
}

// Whoever comes back takes his old place; whoever is new gets none here.
export async function seatOf(road, code, name) {
  const own = lastSeat(road, code);
  if (own.id && (await take(own.id)) !== false) return own;
  const s = await freeSeat(road, code, name);
  return s && (await take(s.id)) ? s : {};
}

export function keepSeat(road, code, me) {
  take(me.id);
  write(store('sessionStorage'), file(road, code), me);
  write(store('localStorage'), file(road, code), [{ ...me, at: Date.now() }, ...all(road, code).filter((s) => s.id !== me.id)].slice(0, 6));
}

export function dropSeat(road, code) {
  const { id } = lastSeat(road, code);
  write(store('sessionStorage'), file(road, code), null);
  if (!id) return;
  const rest = all(road, code).filter((s) => s.id !== id);
  write(store('localStorage'), file(road, code), rest.length ? rest : null);
  grip.get(id)?.();
  grip.delete(id);
}
