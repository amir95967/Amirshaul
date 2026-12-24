// All sound is made on the spot, so there is nothing to download.
const BPM = { school: 112, army: 116, college: 122, matrix: 126, kali: 132, next: 120, space: 104, sea: 92, future: 140 };
const ROOT = { school: 45, army: 43, college: 41, matrix: 48, kali: 40, next: 45, space: 38, sea: 43, future: 41 };
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  constructor(muted) { this.muted = muted; this.step = 0; this.where = 'school'; this.playing = false; }

  // Browsers only allow sound after a tap, so this runs from the start button.
  wake(Ctx = window.AudioContext || window.webkitAudioContext) {
    if (!Ctx) return;
    if (!this.ctx) this.wire(new Ctx());
    if (this.ctx.state === 'suspended') this.ctx.resume?.();
  }

  wire(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.95;
    const comp = ctx.createDynamicsCompressor();
    this.out.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = 0.42;
    // Under water everything sounds as if through a wall.
    this.wall = ctx.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.frequency.value = 18000;
    this.music.connect(this.wall).connect(this.out);
    this.fx = ctx.createGain();
    this.fx.gain.value = 0.8;
    this.fx.connect(this.out);
    const len = ctx.sampleRate * 0.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < len; i += 1) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 1073741823.5) - 1; }
  }

  setMuted(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.95, this.ctx.currentTime, 0.03); }

  tone(type, f0, f1, t, dur, vol, to = this.fx) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(f0, f1, q, t, dur, vol, to = this.fx) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(to);
    s.start(t);
    s.stop(t + Math.min(0.5, dur + 0.02));
  }

  play(name, n = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const seq = (notes, gap, type, vol, dur = 0.2) => notes.forEach((m, i) => this.tone(type, hz(m), hz(m), t + i * gap, dur, vol));
    switch (name) {
      case 'coin': { const m = 79 + SCALE[Math.min(7, Math.floor(n / 4) % 8)]; this.tone('triangle', hz(m), hz(m), t, 0.09, 0.2); this.tone('triangle', hz(m + 5), hz(m + 5), t + 0.05, 0.12, 0.16); break; }
      case 'jump': this.tone('sine', 280, 640, t, 0.2, 0.32); break;
      case 'slide': this.hiss(2400, 500, 1.2, t, 0.34, 0.4); break;
      case 'lane': this.hiss(900, 1900, 1.5, t, 0.1, 0.16); break;
      case 'turn': this.hiss(500, 2600, 1, t, 0.3, 0.36); break;
      case 'land': this.tone('sine', 130, 70, t, 0.09, 0.25); break;
      case 'skill': seq([72, 76, 79, 84], 0.06, 'triangle', 0.3, 0.26); break;
      case 'ai': seq([60, 67, 72, 79, 84, 91], 0.05, 'square', 0.11, 0.3); this.hiss(400, 5000, 1, t, 0.45, 0.24); break;
      case 'smash': this.tone('square', 170, 60, t, 0.14, 0.2); this.hiss(1800, 400, 0.8, t, 0.2, 0.4); break;
      case 'stumble': this.tone('sawtooth', 190, 55, t, 0.28, 0.32); this.hiss(900, 200, 0.8, t, 0.3, 0.6); break;
      case 'caught': this.tone('sawtooth', 330, 48, t, 0.9, 0.32); this.hiss(1400, 120, 0.7, t, 0.48, 0.6); break;
      case 'chapter': seq([64, 69, 73, 76, 81], 0.075, 'triangle', 0.3, 0.5); break;
      case 'close': { const m = 74 + n * 2; this.hiss(1400, 5200, 2.2, t, 0.12, 0.3); this.tone('triangle', hz(m), hz(m + 7), t, 0.14, 0.24); break; }
      case 'help': seq([67, 74, 79], 0.05, 'triangle', 0.32, 0.24); break;
      case 'jet': this.hiss(300, 2600, 0.8, t, 0.42, 0.6); this.tone('sawtooth', 90, 210, t, 0.36, 0.14); break;
      case 'rock': this.tone('sine', 110, 34, t, 0.4, 0.7); this.hiss(700, 120, 0.7, t, 0.36, 0.5); break;
      case 'portal': this.hiss(300, 7000, 0.7, t, 0.49, 0.5); seq([57, 64, 69, 76, 81, 88], 0.06, 'triangle', 0.26, 0.7); break;
      case 'medal': seq([76, 81, 85, 88], 0.09, 'triangle', 0.3, 0.45); break;
      case 'say': this.tone('sine', 620, 880, t, 0.09, 0.22); break;
      case 'win': seq([69, 73, 76, 81, 76, 81, 85, 88], 0.12, 'triangle', 0.34, 0.6); seq([45, 45, 52, 57], 0.24, 'square', 0.13, 0.4); break;
      default:
    }
  }

  start(where) { this.where = where || this.where; if (!this.ctx || this.playing) return; this.playing = true; this.at = this.ctx.currentTime + 0.06; this.timer = setInterval(() => this.fill(), 60); this.fill(); }

  stop() { this.playing = false; clearInterval(this.timer); }

  // Which instruments each world has.
  voice() { return { space: ['sine', 'triangle', 0.13, 12], sea: ['sine', 'sine', 0.2, 12], future: ['sawtooth', 'sawtooth', 0.05, 24] }[this.where] || ['triangle', 'square', 0.085, 24]; }

  fill(until = this.ctx.currentTime + 0.18) {
    while (this.at < until) { this.beat(this.at, this.step); this.step = (this.step + 1) % 64; this.at += 60 / BPM[this.where] / 4; }
  }

  beat(t, i) {
    const n = i % 16;
    const bar = Math.floor(i / 16);
    const root = ROOT[this.where] + [0, 0, -4, -2][bar];
    const m = this.music;
    const [low, lead, vol, up] = this.voice();
    if (n === 0) this.wall.frequency.setTargetAtTime(this.where === 'sea' ? 850 : 18000, t, 0.25);
    // Long chords hang over space and the sea
    if (n === 0 && (this.where === 'space' || this.where === 'sea')) for (const q of [24, 31, 36, 39]) this.tone('triangle', hz(root + q), hz(root + q), t, 2.1, 0.07, m);
    if (n % 4 === 0) this.tone('sine', 150, 45, t, 0.16, 0.85, m);
    if (n === 4 || n === 12) this.hiss(1900, 1300, 0.7, t, 0.13, 0.42, m);
    if (n % 4 === 2) this.hiss(8200, 7600, 1.4, t, 0.04, 0.3, m);
    if (n % 2 === 0 && n !== 4) this.tone(low, hz(root - (n % 8 === 6 ? 5 : 0)), hz(root - (n % 8 === 6 ? 5 : 0)), t, 0.17, low === 'sawtooth' ? 0.3 : 0.62, m);
    const k = [0, -1, 3, -1, 4, -1, 2, 5, -1, 3, -1, 4, 6, -1, 2, -1][(n + bar * 3) % 16];
    if (k >= 0) this.tone(lead, hz(root + up + 12 * (up < 24) + SCALE[k]), hz(root + up + 12 * (up < 24) + SCALE[k]), t, up < 24 ? 0.34 : 0.11, vol, m);
  }
}
