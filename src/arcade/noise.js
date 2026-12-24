// Sounds that go on for as long as something moves: an engine, the wind, a ball that rolls.
export class Hum {
  // kind: engine | wind | roll | buzz
  constructor(sound, kind) { this.sound = sound; this.kind = kind; }

  set(pitch, vol) {
    const { sound } = this;
    if (!sound.ctx) return;
    if (!this.g) this.build(sound.ctx);
    const t = sound.ctx.currentTime;
    this.g.gain.setTargetAtTime(sound.muted ? 0 : vol, t, 0.06);
    for (const [p, k] of this.move) p.setTargetAtTime(pitch * k, t, 0.05);
  }

  build(ctx) {
    this.g = ctx.createGain();
    this.g.gain.value = 0;
    this.g.connect(this.sound.out);
    this.move = [];
    this.src = [];
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = this.sound.noise; s.loop = true; s.start(); this.src.push(s); return s; };
    const filter = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    if (this.kind === 'engine') {
      const f = filter('lowpass', 900, 1.2);
      for (const [type, k, v] of [['sawtooth', 1, 0.5], ['square', 0.5, 0.42], ['sawtooth', 2.01, 0.16]]) { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = type; o.frequency.value = 60; g.gain.value = v; o.connect(g).connect(f); o.start(); this.src.push(o); this.move.push([o.frequency, k]); }
      this.move.push([f.frequency, 9]);
      f.connect(this.g);
    } else if (this.kind === 'buzz') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = 50;
      const f = filter('lowpass', 420, 2);
      o.connect(f).connect(this.g);
      o.start();
      this.src.push(o);
      this.move.push([o.frequency, 1]);
    } else {
      const f = filter('bandpass', this.kind === 'wind' ? 500 : 180, this.kind === 'wind' ? 0.6 : 1.1);
      noise().connect(f).connect(this.g);
      this.move.push([f.frequency, 1]);
    }
  }

  quiet() { if (this.g) this.g.gain.setTargetAtTime(0, this.sound.ctx.currentTime, 0.08); }
}
