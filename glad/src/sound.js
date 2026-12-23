// Musikken er et ferdig opptak som følger tidslinjen i main.js: melodien starter når båndet skriver,
// celloen kommer inn og melodien løfter seg når lokket går av. Etterpå går andre vers i løkke.
const LOOP = [64.98, 119.7];
// Mens glasset venter på å bli åpnet
const WAIT = [6.84, 20.52];
const LEVEL = 1;
// [start, varighet] i effekter.mp3
const CLIPS = {
  glass: [[0.2, 0.38], [0.64, 0.38], [1.08, 0.38], [1.52, 0.38], [1.96, 0.38], [2.4, 0.38], [2.84, 0.38], [3.28, 0.38], [3.72, 0.38], [4.16, 0.38]],
  bord: [[4.6, 0.3], [4.96, 0.3], [5.32, 0.3], [5.68, 0.3], [6.04, 0.3], [6.4, 0.3]],
  lokk: [[6.76, 0.45]],
  plopp: [[7.27, 0.5]],
  silke: [[7.83, 1.0]],
  toner: [[8.89, 2.2], [11.15, 2.2], [13.41, 2.2], [15.67, 2.2], [17.93, 2.2], [20.19, 2.2]],
  sprekk: [[22.45, 0.6]],
  knekk: [[23.11, 0.36], [23.53, 0.36], [23.95, 0.36], [24.37, 0.36], [24.79, 0.36], [25.21, 0.36]],
  sprikk: [[25.63, 0.55], [26.24, 0.55], [26.85, 0.55]],
  knus: [[27.46, 2.6]],
  klirr: [[30.12, 0.42], [30.6, 0.42], [31.08, 0.42], [31.56, 0.42], [32.04, 0.42], [32.52, 0.42]],
};
const TICK = 0.1; // et lite klikk i starten av filen viser om nettleseren forskyver lyden

const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url);
  const data = await res.arrayBuffer();
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return new Promise((ok, no) => new AC(1, 1, 44100).decodeAudioData(data, ok, no));
};

export class Sound {
  constructor() {
    this.on = true;
    this.next = {};
    this.last = {};
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx?.suspend();
      else this.ctx?.resume();
    });
  }

  // Lastes i bakgrunnen. Øk v når en lydfil byttes, ellers kan telefonen spille den gamle.
  // Uten lyd virker siden som før.
  load() {
    get('lyd/ventemusikk.mp3?v=2').then((b) => {
      this.idle = b;
      if (this.wanted) this.wait();
    }).catch(() => {});
    get('lyd/effekter.mp3?v=4').then((b) => {
      const d = b.getChannelData(0);
      const i = d.findIndex((v) => Math.abs(v) > 0.2);
      this.shift = i < 0 ? 0 : i / b.sampleRate - TICK;
      this.fx = b;
    }).catch(() => {});
    get('lyd/musikk.mp3?v=2').then((b) => {
      this.song = b;
      if (this.since !== undefined) this.begin();
    }).catch(() => {});
  }

  // Må kalles fra et trykk, ellers blokkerer nettleseren lyden.
  start() {
    if (this.ctx) return this.ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain();
    this.out.gain.value = this.on ? 1 : 0;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -4;
    limit.knee.value = 3;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    this.out.connect(limit).connect(c.destination);
    this.band = c.createGain();
    this.band.gain.value = LEVEL;
    this.band.connect(this.out);
    // Eldre iPhoner låser først opp når noe spilles av i selve trykket
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start();
    c.resume();
  }

  source(buffer, [from, to], at, fade) {
    const c = this.ctx;
    const s = c.createBufferSource();
    const g = c.createGain();
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = from;
    s.loopEnd = to;
    g.gain.setValueAtTime(fade ? 0 : 1, c.currentTime);
    if (fade) g.gain.linearRampToValueAtTime(1, c.currentTime + fade);
    s.connect(g).connect(this.band);
    s.start(0, at);
    return { s, g };
  }

  fade(playing) {
    if (!playing) return;
    const t = this.ctx.currentTime;
    playing.g.gain.cancelScheduledValues(t);
    playing.g.gain.setTargetAtTime(0, t, 0.18);
    playing.s.stop(t + 1.2);
  }

  // Ventemusikk til sløyfen trekkes opp
  wait() {
    this.wanted = true;
    if (!this.ctx || !this.idle || this.waiting) return;
    this.waiting = this.source(this.idle, WAIT, 0, 0);
  }

  hush() {
    this.wanted = false;
    this.fade(this.waiting);
    this.waiting = null;
  }

  // Musikken fra begynnelsen. Er den ikke lastet ennå, fortsetter ventemusikken så lenge.
  play() {
    if (!this.ctx) return;
    this.stop();
    this.since = this.ctx.currentTime;
    if (this.song) this.begin();
  }

  begin() {
    let at = this.ctx.currentTime - this.since;
    const late = at > 0.05;
    if (at > LOOP[1]) at = LOOP[0] + ((at - LOOP[0]) % (LOOP[1] - LOOP[0]));
    this.hush();
    this.now = this.source(this.song, LOOP, at, late ? 0.8 : 0);
  }

  stop() {
    this.since = undefined;
    this.fade(this.now);
    this.now = null;
  }

  // Musikken viker litt mens nøttene skrangler
  duck(on) {
    if (this.ctx) this.band.gain.setTargetAtTime(LEVEL * (on ? 0.55 : 1), this.ctx.currentTime, on ? 0.12 : 0.5);
  }

  toggle() {
    this.on = !this.on;
    if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.05);
    return this.on;
  }

  // gap er korteste tid mellom to like lyder, spread er tilfeldig tonehøyde
  effect(name, { vol = 1, delay = 0, gap = 0, spread = 0, pan = 0, pick, wait = false } = {}) {
    const c = this.ctx;
    if (!c || !this.fx || !this.on || (c.state !== 'running' && !wait)) return;
    const t = c.currentTime + delay;
    if (gap) {
      if (t < (this.next[name] || 0)) return;
      this.next[name] = t + gap * (0.6 + Math.random() * 0.8);
    }
    const all = CLIPS[name];
    // Aldri samme opptak to ganger på rad
    let i = pick ?? Math.floor(Math.random() * all.length);
    if (pick === undefined && all.length > 1 && i === this.last[name]) i = (i + 1) % all.length;
    this.last[name] = i;
    const [from, len] = all[i];
    const s = c.createBufferSource();
    const g = c.createGain();
    s.buffer = this.fx;
    s.playbackRate.value = 1 + (Math.random() * 2 - 1) * spread;
    g.gain.value = vol;
    let end = s.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      end = end.connect(p);
    }
    end.connect(this.out);
    s.start(t, Math.max(0, from + this.shift), len);
  }

  // Nøtt mot glass. power er 0 til 1.
  clack(power) {
    this.effect('glass', { vol: 0.2 + 1.1 * power ** 1.2, gap: 0.034, spread: 0.07, pan: Math.random() * 0.8 - 0.4 });
  }

  // Nøtt mot bordet
  knock(power, pan) {
    this.effect('bord', { vol: 0.05 + 0.3 * power, gap: 0.045, spread: 0.12, pan });
  }

  // Glasskår som lander
  tinkle(power, pan) {
    this.effect('klirr', { vol: 0.06 + 0.2 * power, gap: 0.05, spread: 0.2, pan: Math.max(-0.7, Math.min(0.7, pan)) });
  }

  // Skall som sprekker mot bordet
  crack(power, pan) {
    this.effect('knekk', { vol: 0.12 + 0.4 * power, gap: 0.05, spread: 0.15, pan });
  }

  // Noen celestatoner som passer til tonearten
  chime(n = 1) {
    const from = Math.floor(Math.random() * (7 - n));
    for (let i = 0; i < n; i++) this.effect('toner', { vol: 0.4, delay: i * 0.085, pick: from + i });
  }
}
