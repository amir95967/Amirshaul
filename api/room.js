// The meeting place for a race. It passes short sealed notes between the players of one room and
// remembers the last hello of each, so a friend can come in while the others are looking at another app.
// It cannot read the notes: they are locked with the room's code, which is never sent here.
import http from 'node:http';
import { WebSocketServer } from 'ws';

const rooms = new Map(); // id -> { socks: Set, kept: Map(sender -> { note, at }) }
const KEEP = 10 * 60 * 1000;
const MOST = 8;

const server = http.createServer((_, res) => { res.writeHead(426, { 'Content-Type': 'text/plain' }); res.end('WebSocket only'); });
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });

const ours = (origin, host) => { try { const h = new URL(origin).hostname; return h === String(host).split(':')[0] || h === 'localhost' || h === '127.0.0.1'; } catch { return false; } };

server.on('upgrade', (req, socket, head) => {
  const id = new URL(req.url, 'http://x').searchParams.get('r') || '';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!/^[a-f0-9]{32}$/.test(id) || !ours(req.headers.origin, host)) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, (ws) => enter(ws, id));
});

function enter(ws, id) {
  if (!rooms.has(id)) rooms.set(id, { socks: new Set(), kept: new Map() });
  const room = rooms.get(id);
  if (room.socks.size >= MOST) { ws.close(4001, 'full'); return; }
  room.socks.add(ws);
  ws.seen = Date.now();
  const now = Date.now();
  for (const [who, k] of room.kept) { if (now - k.at > KEEP) room.kept.delete(who); else ws.send(`k${String(Math.min(999, Math.round((now - k.at) / 1000))).padStart(3, '0')}${k.note}`); }

  let second = 0;
  let count = 0;
  // Hellos kept for a newcomer go out with their age in front: k, three digits of seconds, the note.
  // A note: one letter for its kind (h hello, m message, b goodbye), eight for the sender, then the sealed part.
  ws.on('message', (data) => {
    const note = String(data);
    ws.seen = Date.now();
    if (note === 'ping') { ws.send('pong'); return; }
    const s = Math.floor(ws.seen / 1000);
    if (s !== second) { second = s; count = 0; }
    count += 1;
    if (count > 90 || !/^[hmb][a-f0-9]{8}[A-Za-z0-9+/=]*$/.test(note)) return;
    const who = note.slice(1, 9);
    if (note[0] === 'h' && (room.kept.has(who) || room.kept.size < MOST * 2)) room.kept.set(who, { note, at: ws.seen });
    if (note[0] === 'b') room.kept.delete(who);
    for (const other of room.socks) if (other !== ws && other.readyState === 1) other.send(note);
  });
  const leave = () => { room.socks.delete(ws); };
  ws.on('close', leave);
  ws.on('error', leave);
}

// Lines that went quiet are closed, and empty rooms are forgotten.
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    for (const ws of room.socks) if (now - ws.seen > 45000) ws.close(4002, 'quiet');
    for (const [who, k] of room.kept) if (now - k.at > KEEP) room.kept.delete(who);
    if (!room.socks.size && !room.kept.size) rooms.delete(id);
  }
}, 15000).unref();

export default server;
