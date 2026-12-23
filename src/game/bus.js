// Carries notes between the players of a room. Every note goes out on more than one road at once
// and is counted once, so a road that is closed on somebody's network is not noticed.
const OWN = (import.meta.env.DEV && new URLSearchParams(location.search).get('relay')) || `${location.origin.replace(/^http/, 'ws')}/api/room`;
const SPARE = (import.meta.env.DEV && new URLSearchParams(location.search).get('spare')?.split(',')) || (import.meta.env.DEV ? [] : ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']);

const enc = new TextEncoder();
const dec = new TextDecoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const to64 = (b) => btoa(String.fromCharCode(...b));
const from64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// One line that keeps coming back until it is told to stop.
class Line {
  constructor(url, protocol, hear, state) {
    Object.assign(this, { url, protocol, hear, state, up: false, off: false, wait: 400 });
    this.dial();
  }

  dial() {
    if (this.off) return;
    clearTimeout(this.again);
    let ws;
    try { ws = this.protocol ? new WebSocket(this.url, this.protocol) : new WebSocket(this.url); } catch { this.later(); return; }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    const slow = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => { clearTimeout(slow); this.opened(); };
    ws.onmessage = (e) => this.heard(e.data);
    ws.onclose = () => { clearTimeout(slow); if (this.ws !== ws) return; this.set(false); this.closed?.(); this.later(); };
  }

  later() { if (this.off) return; clearTimeout(this.again); this.again = setTimeout(() => this.dial(), this.wait); this.wait = Math.min(8000, this.wait * 1.8); }

  // Back from another app: do not wait for the next try, and do not trust a line that slept.
  wake() { if (this.off) return; this.wait = 400; const old = this.ws; if (old && old.readyState <= 1) { this.ws = null; old.close(); this.set(false); this.closed?.(); } this.dial(); }

  set(v) { if (this.up !== v) { this.up = v; if (v) this.wait = 400; this.state(); } }

  opened() { this.set(true); }

  heard(data) { if (typeof data === 'string') this.hear(data); }

  send(text) { if (this.up && this.ws.readyState === 1) this.ws.send(text); }

  stop() { this.off = true; clearTimeout(this.again); this.closed?.(); try { this.ws?.close(); } catch { /* closed */ } }
}

// The spare road speaks MQTT, the little of it that is needed here.
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const packet = (type, body) => { const len = []; let n = body.length; do { len.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return new Uint8Array([type, ...len, ...body]); };
class SpareLine extends Line {
  constructor(url, topic, hear, state) { super(url, 'mqtt', hear, state); this.topic = topic; }

  opened() { this.left = new Uint8Array(0); this.ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str(`as${hex(crypto.getRandomValues(new Uint8Array(8)))}`)])); this.ping = setInterval(() => { if (this.ws?.readyState === 1) this.ws.send(new Uint8Array([0xc0, 0])); }, 25000); }

  closed() { clearInterval(this.ping); }

  // Packets may come in pieces or several together, so they are put in line first.
  heard(data) {
    const add = new Uint8Array(data);
    const b = new Uint8Array(this.left.length + add.length);
    b.set(this.left);
    b.set(add, this.left.length);
    let i = 0;
    for (;;) {
      let n = 0;
      let k = 1;
      let q = i + 1;
      let whole = false;
      for (; q < b.length && !whole; q += 1) { n += (b[q] & 127) * k; k *= 128; whole = b[q] < 128; }
      if (!whole || q + n > b.length) break;
      const type = b[i] >> 4;
      if (type === 2) { if (b[q + 1] === 0) this.ws.send(packet(0x82, [0, 1, ...str(this.topic), 0])); else this.ws.close(); }
      if (type === 9) this.set(true);
      if (type === 3) { const t = (b[q] << 8) | b[q + 1]; this.hear(dec.decode(b.subarray(q + 2 + t, q + n))); }
      i = q + n;
    }
    this.left = b.slice(i);
    if (this.left.length > 65536) this.ws.close();
  }

  send(text) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, [...str(this.topic), ...enc.encode(text)])); }
}

export class Bus {
  // hear(kind, from, note, age in seconds)   state(isConnected)
  // The count goes on from the clock, so notes sent after a reload are newer than those before it.
  constructor(code, id, hear, state) { Object.assign(this, { code, hear, state, n: Math.floor(Date.now() / 5), seen: new Map(), lines: [] }); this.id = id || hex(crypto.getRandomValues(new Uint8Array(4))); }

  async open() {
    const raw = await crypto.subtle.digest('SHA-256', enc.encode(`life-race key ${this.code}`));
    this.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    this.farewell = await this.seal('b', {}); // ready beforehand: a closing page has no time to prepare it
    const place = hex(await crypto.subtle.digest('SHA-256', enc.encode(`life-race room ${this.code}`))).slice(0, 32);
    if (this.off) return;
    const hear = (t) => this.take(t);
    const state = () => this.state(this.lines.some((l) => l.up));
    this.lines.push(new Line(`${OWN}?r=${place}`, '', hear, state));
    for (const u of SPARE) this.lines.push(new SpareLine(u, `amirshaul-life-race/${place}`, hear, state));
  }

  async seal(kind, note) {
    this.n += 1;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify({ ...note, q: this.n }))));
    const both = new Uint8Array(12 + sealed.length);
    both.set(iv);
    both.set(sealed, 12);
    return kind + this.id + to64(both);
  }

  async say(kind, note) { const text = await this.seal(kind, note); this.shout(text); }

  shout(text) { for (const l of this.lines) l.send(text); }

  async take(text) {
    let age = 0;
    if (/^k\d{3}h/.test(text)) { age = Number(text.slice(1, 4)); text = text.slice(4); }
    if (typeof text !== 'string' || text.length > 2048 || !/^[hmb][a-f0-9]{8}/.test(text)) return;
    const from = text.slice(1, 9);
    if (from === this.id) return;
    let note;
    try {
      const b = from64(text.slice(9));
      note = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, this.key, b.subarray(12))));
    } catch { return; }
    if (!Number.isInteger(note?.q)) return;
    if (text[0] === 'b') { this.hear('b', from, note, 0); return; }
    // The same note arrives by every road. Count it once.
    let s = this.seen.get(from);
    if (!s) { if (this.seen.size > 40) return; s = { top: 0, last: new Set() }; this.seen.set(from, s); }
    if (s.last.has(note.q) || note.q < s.top - 200) return;
    s.last.add(note.q);
    s.top = Math.max(s.top, note.q);
    if (s.last.size > 400) s.last = new Set([...s.last].slice(-200));
    this.hear(text[0], from, note, age);
  }

  wake() { for (const l of this.lines) l.wake(); }

  close() { this.off = true; for (const l of this.lines) l.stop(); }
}
