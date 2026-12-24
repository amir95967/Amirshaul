// The meeting place of a room. It passes short sealed notes between the players and remembers the last
// hello of each, so a friend can come in while the others are looking at another app. It cannot read the
// notes: they are locked with the room's code, which is never sent here.
//
// There may be several copies of this server at once, and two friends may land on different ones. So the
// copies talk to each other over the same public post (MQTT) that the players use as their second road.
// Networks that do not let WebSockets through are served over plain requests: a stream to listen, posts to speak.
import { Buffer } from 'node:buffer';
import http from 'node:http';
import process from 'node:process';
import WebSocket, { WebSocketServer } from 'ws';

const rooms = new Map(); // id -> { socks: Set, kept: Map(sender -> { note, at }), near: Map(sender -> at), far: Map(sender -> at), told: Set }
const KEEP = 10 * 60 * 1000;
const MOST = 12;
// The host cuts a line of five minutes, and with it everybody else on this copy. So lines are closed here a little earlier, not all at once; a player's page dials again by itself.
const LIFE = Number(process.env.ROOM_LIFE) || 255000;
const renew = (sock) => setTimeout(() => { if (sock.readyState === 1) sock.close(4003, 'renew'); }, LIFE * (1 + Math.random() * 0.12));
const POSTS = (process.env.ROOM_POSTS || 'wss://broker.hivemq.com:8884/mqtt,wss://broker.emqx.io:8084/mqtt').split(',').filter(Boolean);
const TOPIC = 'amirshaul-life-race/';
const COPY = Math.random().toString(36).slice(2, 8);
const ID = /^[a-f0-9]{32}$/;
const NOTE = /^[hmb][a-f0-9]{8}[A-Za-z0-9+/=]*$/;
const OLD = /^k\d{3}h[a-f0-9]{8}[A-Za-z0-9+/=]*$/;

const ours = (origin, host) => { try { const h = new URL(origin).hostname; return h === String(host).split(':')[0] || h === 'localhost' || h === '127.0.0.1'; } catch { return false; } };
const hostOf = (req) => req.headers['x-forwarded-host'] || req.headers.host;
const aged = (k) => `k${String(Math.min(999, Math.round((Date.now() - k.at) / 1000))).padStart(3, '0')}${k.note}`;

/* ---- the post between the copies: as much MQTT as is needed ---- */
const text = (s) => { const b = Buffer.from(s); return Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]); };
const packet = (type, ...body) => { const b = Buffer.concat(body); const len = []; let n = b.length; do { len.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return Buffer.concat([Buffer.from([type, ...len]), b]); };
class Post {
  constructor(url) { Object.assign(this, { url, up: false, wait: 500, left: Buffer.alloc(0) }); }

  // Open for as long as there is a room to serve.
  want() { if (this.ws || !rooms.size) return; clearTimeout(this.again); this.dial(); }

  dial() {
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt', { handshakeTimeout: 7000, perMessageDeflate: false }); } catch { return; }
    this.ws = ws;
    this.left = Buffer.alloc(0);
    this.last = Date.now();
    ws.on('open', () => ws.send(packet(0x10, text('MQTT'), Buffer.from([4, 2, 0, 60]), text(`as${COPY}${Math.random().toString(36).slice(2, 10)}`))));
    ws.on('message', (d) => { this.last = Date.now(); this.read(Buffer.isBuffer(d) ? d : Buffer.from(d)); });
    ws.on('error', () => {});
    ws.on('close', () => { if (this.ws !== ws) return; this.ws = null; this.up = false; if (rooms.size) { this.again = setTimeout(() => this.want(), this.wait); this.wait = Math.min(15000, this.wait * 2); } });
  }

  read(add) {
    const b = this.left.length ? Buffer.concat([this.left, add]) : add;
    let i = 0;
    for (;;) {
      let n = 0;
      let k = 1;
      let q = i + 1;
      let whole = false;
      for (; q < b.length && !whole; q += 1) { n += (b[q] & 127) * k; k *= 128; whole = b[q] < 128; }
      if (!whole || q + n > b.length) break;
      const type = b[i] >> 4;
      if (type === 2) { if (b[q + 1] === 0) { this.up = true; this.wait = 500; for (const id of rooms.keys()) this.join(id); } else this.ws?.close(); }
      if (type === 9) for (const id of rooms.keys()) if (!rooms.get(id).asked?.has(this)) { (rooms.get(id).asked ??= new Set()).add(this); this.say(id, `q${COPY}`); }
      if (type === 3) { const t = (b[q] << 8) | b[q + 1]; const topic = b.toString('utf8', q + 2, q + 2 + t); if (topic.startsWith(TOPIC)) fromPost(topic.slice(TOPIC.length), b.toString('utf8', q + 2 + t, q + n), this); }
      i = q + n;
    }
    this.left = Buffer.from(b.subarray(i));
    if (this.left.length > 1e5) this.ws?.close();
  }

  join(id) { if (this.up) this.ws.send(packet(0x82, Buffer.from([0, 1]), text(TOPIC + id), Buffer.from([0]))); }

  part(id) { if (this.up) this.ws.send(packet(0xa2, Buffer.from([0, 2]), text(TOPIC + id))); }

  say(id, note) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, text(TOPIC + id), Buffer.from(note))); }

  check() {
    if (!this.ws) { this.want(); return; }
    if (!rooms.size || Date.now() - this.last > 75000) { const { ws } = this; this.ws = null; this.up = false; ws.terminate(); if (rooms.size) this.want(); return; }
    if (this.up) this.ws.send(Buffer.from([0xc0, 0]));
  }
}
const posts = POSTS.map((u) => new Post(u));
const tell = (id, note, but) => { for (const p of posts) if (p !== but) p.say(id, note); };

/* ---- rooms ---- */
function open(id) {
  if (!rooms.has(id)) {
    if (rooms.size > 400) return null;
    rooms.set(id, { socks: new Set(), kept: new Map(), near: new Map(), far: new Map(), told: new Set() });
    for (const p of posts) { p.want(); p.join(id); }
  }
  return rooms.get(id);
}

// Has this very note been handled here before?
function twice(room, note) {
  const key = note.slice(0, 60);
  if (room.told.has(key)) return true;
  room.told.add(key);
  if (room.told.size > 900) room.told = new Set([...room.told].slice(-450));
  return false;
}
const keep = (room, note, at = Date.now()) => { const who = note.slice(1, 9); if (note[0] === 'h') { const old = room.kept.get(who); if ((old || room.kept.size < 24) && !(old?.at > at)) room.kept.set(who, { note, at }); } else if (note[0] === 'b') room.kept.delete(who); };
const spread = (room, note, but) => { for (const s of room.socks) if (s !== but && s.readyState === 1) s.send(note); };

// From a player connected to this copy
function fromHere(id, note, sock) {
  const room = open(id);
  if (!room || twice(room, note)) return;
  const now = Date.now();
  room.near.set(note.slice(1, 9), now);
  keep(room, note);
  spread(room, note, sock);
  // Moves go out only while somebody is known to be elsewhere; hellos and other news always do.
  const apart = [...room.far].some(([who, at]) => now - at < 15000 && !(now - (room.near.get(who) || 0) < 5000));
  if (note[0] !== 'm' || apart || sock.plain) tell(id, note);
}

function fromPost(id, note, post) {
  const room = rooms.get(id);
  if (!room || note.length > 2100) return;
  if (/^q[a-z0-9]{1,12}$/.test(note)) { if (note.slice(1) !== COPY) for (const k of room.kept.values()) if (Date.now() - k.at < KEEP) post.say(id, aged(k)); return; }
  if (OLD.test(note)) { const at = Date.now() - Number(note.slice(1, 4)) * 1000; const real = note.slice(4); if (twice(room, `k${real}`)) return; keep(room, real, at); spread(room, note); return; }
  if (!NOTE.test(note)) return;
  room.far.set(note.slice(1, 9), Date.now());
  if (room.far.size > 60) room.far.delete(room.far.keys().next().value);
  if (twice(room, note)) return;
  keep(room, note);
  spread(room, note);
}

// Everything a newcomer should know. sock: anything with send, close and readyState
function enter(sock, id) {
  const room = open(id);
  if (!room || room.socks.size >= MOST) { sock.close(4001, 'full'); return false; }
  room.socks.add(sock);
  sock.seen = Date.now();
  for (const [who, k] of room.kept) { if (Date.now() - k.at > KEEP) room.kept.delete(who); else sock.send(aged(k)); }
  return true;
}
const leave = (sock, id) => { rooms.get(id)?.socks.delete(sock); };

/* ---- plain requests ---- */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const id = url.searchParams.get('r') || '';
  const say = (code, body = '') => { res.writeHead(code, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end(body); };
  if (url.searchParams.has('health')) { say(200, JSON.stringify({ copy: COPY, rooms: rooms.size, posts: posts.map((p) => p.up), up: Math.round(process.uptime()) })); return; }
  const { origin } = req.headers;
  if (!ID.test(id) || (origin && !ours(origin, hostOf(req))) || /cross-site/.test(req.headers['sec-fetch-site'] || '')) { say(403); return; }
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    const sock = { plain: true, readyState: 1, send: (note) => res.write(`data: ${note}\n\n`), close: () => { sock.readyState = 3; res.end(); } };
    res.write(`: ${COPY}\n\n`);
    if (!enter(sock, id)) return;
    const beat = setInterval(() => { sock.seen = Date.now(); res.write('data: pong\n\n'); }, 5000);
    const end = renew(sock);
    req.on('close', () => { clearInterval(beat); clearTimeout(end); sock.readyState = 3; leave(sock, id); });
    return;
  }
  if (req.method !== 'POST') { say(405); return; }
  let body = '';
  req.on('data', (d) => { body += d; if (body.length > 40000) req.destroy(); });
  req.on('end', () => { let n = 0; for (const note of body.split('\n')) if (NOTE.test(note) && note.length < 2100 && (n += 1) < 30) fromHere(id, note, { plain: true }); say(204); });
});

/* ---- sockets ---- */
const wss = new WebSocketServer({ noServer: true, maxPayload: 2100, perMessageDeflate: false });
server.on('upgrade', (req, socket, head) => {
  const id = new URL(req.url, 'http://x').searchParams.get('r') || '';
  if (!ID.test(id) || !ours(req.headers.origin, hostOf(req))) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, (ws) => {
    if (!enter(ws, id)) return;
    const end = renew(ws);
    let second = 0;
    let count = 0;
    ws.on('message', (data) => {
      const note = String(data);
      ws.seen = Date.now();
      if (note === 'ping') { ws.send('pong'); return; }
      if (note === 'who') { ws.send(`i${JSON.stringify({ copy: COPY, socks: rooms.get(id)?.socks.size, posts: posts.map((p) => p.up), near: rooms.get(id)?.near.size, far: rooms.get(id)?.far.size })}`); return; }
      const s = Math.floor(ws.seen / 1000);
      if (s !== second) { second = s; count = 0; }
      count += 1;
      if (count > 90 || !NOTE.test(note)) return;
      fromHere(id, note, ws);
    });
    ws.on('close', () => { clearTimeout(end); leave(ws, id); });
    ws.on('error', () => leave(ws, id));
  });
});

// Lines that went quiet are closed, and empty rooms are forgotten.
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    for (const s of room.socks) if (now - s.seen > 45000) s.close(4002, 'quiet');
    for (const [who, k] of room.kept) if (now - k.at > KEEP) room.kept.delete(who);
    for (const list of [room.near, room.far]) for (const [who, at] of list) if (now - at > 60000) list.delete(who);
    if (!room.socks.size && !room.kept.size) { rooms.delete(id); for (const p of posts) p.part(id); }
  }
  for (const p of posts) p.check();
}, 15000).unref();

export default server;
