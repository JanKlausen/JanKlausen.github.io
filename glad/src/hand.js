import { lerp, smooth } from './util.js';

// Sekunder uten trykk før hånden kommer første, andre og tredje gang. Etter det gir den seg.
const WAIT = [4, 9, 16];
const FIRST = 0.9; // første trykk, i sekunder etter at den kom
const NEXT = 1.5; // og så lenge til det neste
const away = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

// En liten hånd som viser at man kan trykke på nøttene og glasset. Den kommer bare når alt ligger i ro og
// ingen har trykket på en stund, og viser bare det man ikke har funnet selv.
export class Hand {
  // targets er { navn: { find, touch } }. find gir et punkt i scenen, og touch er svaret når hånden trykker.
  constructor(el, camera, targets, calm) {
    Object.assign(this, { el, camera, targets, calm });
    this.known = new Set();
    this.alpha = 0;
    this.reset();
  }

  reset() {
    this.shows = 0;
    this.leave();
  }

  // Viker med en gang noen trykker eller noe annet skjer
  leave() {
    this.idle = this.hush = 0;
    this.stops = null;
  }

  start() {
    this.camera.updateMatrixWorld();
    const names = Object.keys(this.targets).filter((n) => !this.known.has(n));
    const stops = names.map((n) => ({ ...this.targets[n], at: this.targets[n].find() })).filter((s) => s.at);
    this.idle = 0;
    if (!stops.length) return;
    if (stops.length === 1) stops.push(stops[0]);
    this.stops = stops;
    this.t = 0;
    this.taps = 0;
    this.shows++;
  }

  // busy: noe er i gang. noise: noe beveger seg eller blir sagt, så det er for tidlig å komme.
  step(dt, busy, noise) {
    if (busy) this.leave();
    this.idle += dt;
    this.hush = noise ? 0 : this.hush + dt;
    // Har man alt funnet noe selv, er det bedre tid
    const wait = WAIT[Math.max(this.shows, this.known.size)];
    if (!this.stops && this.idle > wait && this.hush > 0.8) this.start();
    if (this.stops) this.show(dt);
    else if (this.alpha) this.paint(Math.max(0, this.alpha - dt * 5));
  }

  show(dt) {
    this.camera.updateMatrixWorld();
    const t = (this.t += dt);
    const { stops, calm } = this;
    const last = FIRST + NEXT * (stops.length - 1);
    let push = 0;
    stops.forEach((s, i) => {
      const hit = FIRST + NEXT * i;
      push += calm ? 0 : away(t, hit - 0.17, hit, hit + 0.06, hit + 0.34);
      if (t < hit || this.taps > i) return;
      this.taps++;
      if (!calm) s.touch(s.at);
    });
    // Fra det ene til det andre i en liten bue
    const i = Math.min(stops.length - 2, Math.max(0, Math.floor((t - FIRST) / NEXT)));
    const k = smooth(FIRST + NEXT * i + 0.36, FIRST + NEXT * (i + 1) - 0.32, t);
    const a = this.screen(stops[i].at);
    const b = this.screen(stops[i + 1].at);
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    const shown = calm ? 1 : smooth(0, 0.5, t);
    this.x = lerp(a.x, b.x, k) + (1 - push) * 3 + (1 - shown) * 6;
    this.y = lerp(a.y, b.y, k) + (1 - push) * 5 + (1 - shown) * 12 - Math.sin(k * Math.PI) * far * 0.1;
    this.size = 1 - push * 0.07;
    this.paint(away(t, 0, 0.5, last + 0.55, last + 1.05));
    if (t >= last + 1.05) this.leave();
  }

  // Hvor et punkt i scenen er på skjermen, i piksler
  screen(at) {
    const p = at.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  paint(alpha) {
    const { style } = this.el;
    this.alpha = alpha;
    style.visibility = alpha ? 'visible' : 'hidden';
    style.opacity = alpha;
    style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px) translate(-40%,-6%) rotate(-16deg) scale(${this.size.toFixed(3)})`;
  }
}
