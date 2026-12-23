// En liten spilledåse, laget med WebAudio slik at ingen lydfil må lastes.
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class MusicBox {
  constructor() {
    this.on = true;
  }

  // Må kalles fra et trykk, ellers blokkerer nettleseren lyden.
  start() {
    if (this.ctx) return this.ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain();
    this.out.gain.value = this.on ? 0.5 : 0;
    this.out.connect(c.destination);
    // Romklang fra kort, avtagende støy
    const len = c.sampleRate * 2.2;
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    const rev = c.createConvolver();
    rev.buffer = buf;
    const wet = c.createGain();
    wet.gain.value = 0.35;
    this.bus = c.createGain();
    this.bus.connect(this.out);
    this.bus.connect(rev).connect(wet).connect(this.out);
  }

  toggle() {
    this.on = !this.on;
    if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.05);
    return this.on;
  }

  note(n, { delay = 0, vol = 0.22, len = 1.8 } = {}) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + delay;
    [[1, 1, 1.3], [2, 0.22, 0.6], [3, 0.06, 0.25]].forEach(([mult, v, l]) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = hz(n - 12) * mult;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len * l);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + len * l + 0.05);
    });
  }

  // En nøtt mot glasset: et kort dunk og litt klang. power er 0 til 1.
  clack(power) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || c.currentTime < (this.quiet || 0)) return;
    const t = c.currentTime;
    this.quiet = t + 0.022 + Math.random() * 0.03;
    if (!this.click) {
      this.click = c.createBuffer(1, c.sampleRate * 0.03, c.sampleRate);
      const d = this.click.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4;
    }
    const knock = c.createBufferSource();
    knock.buffer = this.click;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100 + Math.random() * 1500;
    band.Q.value = 2.5;
    const g = c.createGain();
    g.gain.value = 0.25 + power * 1.1;
    knock.connect(band).connect(g).connect(this.out);
    knock.start(t);
    const ring = c.createOscillator();
    const r = c.createGain();
    ring.frequency.value = 2900 + Math.random() * 1700;
    r.gain.setValueAtTime(0.012 + 0.05 * power, t);
    r.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    ring.connect(r).connect(this.out);
    ring.start(t);
    ring.stop(t + 0.08);
  }

  chord(notes, step = 0.09, opt = {}) {
    notes.forEach((n, i) => this.note(n, { delay: i * step, ...opt }));
  }
}
