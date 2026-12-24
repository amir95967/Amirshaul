// The tables of the nine games: one list per game, the best total of all the stages.
// These games are not played again here as the first one is; a total is checked against what is possible.
import { get, put } from '@vercel/blob';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { NEW } from '../src/arcade/list.js';
import { cleanName, HIDDEN } from '../src/game/names.js';

const KEEP = 300;
const SHOW = 20;
const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });
const order = (a, b) => b.s - a.s || a.d - b.d;
const face = ({ n, s, c }) => ({ n, s, c });
const seen = (rows) => rows.filter((r) => !HIDDEN.includes(r.n));
const file = (g) => `arcade-${g.id}.json`;
const sign = (t) => createHmac('sha256', process.env.BLOB_READ_WRITE_TOKEN || 'dev').update(`arcade|${t}`).digest('hex').slice(0, 32);

async function read(name) {
  const r = await get(name, { access: 'private', useCache: false }).catch((e) => { if (/not.?found/i.test(`${e.name} ${e.message}`)) return null; throw e; });
  if (!r || r.statusCode !== 200) return { rows: [], etag: null };
  const data = await new Response(r.stream).json();
  return { rows: Array.isArray(data.rows) ? data.rows : [], etag: r.blob.etag };
}

export async function GET(request) {
  const q = new URL(request.url, 'http://x').searchParams;
  // Stamped with the time a player first came, so that a total made in no time can be told apart.
  if (q.has('pass')) { const t = Date.now(); return answer({ pass: `${t}.${sign(t)}` }); }
  const g = NEW.find((x) => x.id === q.get('game'));
  if (!g) return answer({ error: 'אין משחק כזה.' }, 404);
  try {
    const { rows } = await read(file(g));
    return answer({ list: seen(rows).slice(0, SHOW).map(face), all: seen(rows).length }, 200, 'public, max-age=0, s-maxage=8, stale-while-revalidate=30');
  } catch (e) {
    console.error('arcade: read failed', e);
    return answer({ error: 'הטבלה לא זמינה כרגע.' }, 503);
  }
}

const recent = new Map();
function tooFast(ip) {
  const now = Date.now();
  if (recent.size > 2000) recent.clear();
  const list = (recent.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  recent.set(ip, list);
  return list.length > 12;
}

// Since when this player has been here, or nothing if the stamp is not ours.
function since(pass) {
  const [t, s] = String(pass || '').split('.');
  if (!/^\d{13}$/.test(t) || !/^[a-f0-9]{32}$/.test(s || '')) return 0;
  return timingSafeEqual(Buffer.from(s), Buffer.from(sign(t))) ? Number(t) : 0;
}

export async function POST(request) {
  if (tooFast(request.headers.get('x-forwarded-for')?.split(',')[0] || '')) return answer({ error: 'רגע, קצת לאט. נסו שוב בעוד דקה.' }, 429);
  let body;
  try { const text = await request.text(); if (text.length > 4000) throw new Error('long'); body = JSON.parse(text); } catch { return answer({ error: 'התוצאה לא התקבלה.' }, 400); }
  const g = NEW.find((x) => x.id === body?.game);
  if (!g) return answer({ error: 'אין משחק כזה.' }, 404);
  const name = cleanName(body.name);
  if (!name) return answer({ error: 'צריך שם של 2 עד 14 אותיות, בלי קללות.' }, 400);
  const best = Array.isArray(body.best) ? body.best.slice(0, g.levels.length) : [];
  const played = best.filter((v) => v > 0).length;
  const from = since(body.pass);
  // A stage may be missing: with friends the cup goes on also after a stage that one did not pass.
  if (!played || !best.every((v) => Number.isInteger(v) && v >= 0 && v <= g.most)) return answer({ error: 'לא הצלחנו לאמת את התוצאה.' }, 422);
  if (!from || Date.now() - from < played * g.least * 1000) return answer({ error: 'לא הצלחנו לאמת את התוצאה. נסו שוב אחרי השלב הבא.' }, 422);

  const key = createHash('sha256').update(`${String(body.id).slice(0, 64)}|${name}`).digest('hex').slice(0, 20);
  const row = { k: key, n: name, s: best.reduce((a, b) => a + b, 0), c: played, d: Date.now() };
  for (let go = 0; go < 6; go += 1) {
    try {
      const { rows, etag } = await read(file(g));
      const old = rows.find((r) => r.k === key);
      const better = !old || row.s > old.s;
      const next = better ? [...rows.filter((r) => r.k !== key), row].sort(order).slice(0, KEEP) : rows;
      if (better) await put(file(g), JSON.stringify({ rows: next }), { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60, ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }) });
      const list = seen(next);
      return answer({ better, place: list.findIndex((r) => r.k === key) + 1, all: list.length, list: list.slice(0, SHOW).map(face) });
    } catch (e) {
      if (!/precondition|already exists|exist/i.test(`${e.name} ${e.message}`)) { console.error('arcade: write failed', e); return answer({ error: 'השמירה לא הצליחה. נסו שוב.' }, 503); }
      await new Promise((ok) => { setTimeout(ok, 60 + Math.random() * 200 * (go + 1)); });
    }
  }
  return answer({ error: 'עומס רגעי בטבלה. נסו שוב.' }, 503);
}
