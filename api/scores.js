// The table of scores. A score is never taken on trust: the moves are played again here and counted.
import { get, put } from '@vercel/blob';
import { createHash } from 'node:crypto';
import { replay } from '../src/game/replay.js';
import { cleanName, HIDDEN } from '../src/game/names.js';

const FILE = 'scores.json';
const KEEP = 500;
const SHOW = 20;

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });
const order = (a, b) => b.s - a.s || a.t - b.t || a.d - b.d;
const face = ({ n, s, w, c, t }) => ({ n, s, w, c, t });
const seen = (rows) => rows.filter((r) => !HIDDEN.includes(r.n));

async function read() {
  const r = await get(FILE, { access: 'private', useCache: false }).catch((e) => { if (/not.?found/i.test(`${e.name} ${e.message}`)) return null; throw e; });
  if (!r || r.statusCode !== 200) return { rows: [], etag: null };
  const data = await new Response(r.stream).json();
  return { rows: Array.isArray(data.rows) ? data.rows : [], etag: r.blob.etag };
}

export async function GET() {
  try {
    const { rows } = await read();
    return answer({ list: seen(rows).slice(0, SHOW).map(face), all: seen(rows).length }, 200, 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');
  } catch (e) {
    console.error('scores: read failed', e);
    return answer({ error: 'הטבלה לא זמינה כרגע.' }, 503);
  }
}

// A gentle brake per address. Addresses stay in memory only and are never stored.
const recent = new Map();
function tooFast(ip) {
  const now = Date.now();
  if (recent.size > 2000) recent.clear();
  const list = (recent.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  recent.set(ip, list);
  return list.length > 8;
}

export async function POST(request) {
  if (tooFast(request.headers.get('x-forwarded-for')?.split(',')[0] || '')) return answer({ error: 'רגע, קצת לאט. נסו שוב בעוד דקה.' }, 429);
  const text = await request.text().catch(() => '');
  if (!text || text.length > 300000) return answer({ error: 'הריצה לא התקבלה.' }, 400);
  let body;
  try { body = JSON.parse(text); } catch { return answer({ error: 'הריצה לא התקבלה.' }, 400); }
  const name = cleanName(body?.name);
  if (!name) return answer({ error: 'צריך שם של 2 עד 14 אותיות, בלי קללות.' }, 400);
  let real = null;
  try { real = replay(body.legs); } catch { /* not a real run */ }
  if (!real) return answer({ error: 'לא הצלחנו לאמת את הריצה.' }, 422);

  const key = createHash('sha256').update(`${String(body.id).slice(0, 64)}|${name}`).digest('hex').slice(0, 20);
  const row = { k: key, n: name, s: real.score, w: real.won, c: real.chapter, t: real.time, f: real.falls, d: Date.now() };
  // Two people may finish at the same moment: whoever comes second reads again and adds to the new list.
  for (let go = 0; go < 6; go += 1) {
    try {
      const { rows, etag } = await read();
      const old = rows.find((r) => r.k === key);
      const better = !old || order(row, old) < 0;
      const next = better ? [...rows.filter((r) => r.k !== key), row].sort(order).slice(0, KEEP) : rows;
      if (better) await put(FILE, JSON.stringify({ rows: next }), { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60, ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }) });
      const list = seen(next);
      const place = list.findIndex((r) => r.k === key) + 1;
      return answer({ score: real.score, best: better ? row.s : old.s, better, place, all: list.length, list: list.slice(0, SHOW).map(face) });
    } catch (e) {
      if (!/precondition|already exists|exist/i.test(`${e.name} ${e.message}`)) { console.error('scores: write failed', e); return answer({ error: 'השמירה לא הצליחה. נסו שוב.' }, 503); }
      await new Promise((ok) => { setTimeout(ok, 60 + Math.random() * 200 * (go + 1)); });
    }
  }
  return answer({ error: 'עומס רגעי בטבלה. נסו שוב.' }, 503);
}
