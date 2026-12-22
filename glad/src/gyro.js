import { clamp } from './util.js';

const D = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Leser hvordan telefonen holdes og gjør det om til et lite kamerautslag.
// Bruker tyngderetningen, ikke rå vinkler, så det ikke hopper når telefonen holdes loddrett.
export class Gyro {
  constructor() {
    this.x = this.y = 0; // -1 til 1
    this.active = false;
    this.now = null;
    this.base = null;
    const E = window.DeviceOrientationEvent;
    // iPhone krever at brukeren sier ja, og spørsmålet må komme fra et trykk
    this.canAsk = typeof E?.requestPermission === 'function';
    // Lytt uansett: kommer det målinger uten at vi har spurt, trengs ikke spørsmålet
    if (E) this.listen();
    addEventListener('orientationchange', () => (this.base = null));
  }

  get mustAsk() {
    return this.canAsk && !this.active;
  }

  listen() {
    addEventListener('deviceorientation', this.read);
  }

  read = (e) => {
    if (e.beta === null || e.gamma === null) return;
    const b = e.beta * D;
    const g = e.gamma * D;
    let x = Math.cos(b) * Math.sin(g);
    let y = -Math.sin(b);
    const z = -Math.cos(b) * Math.cos(g);
    const turn = screen.orientation?.angle ?? window.orientation ?? 0;
    if (turn === 90) [x, y] = [-y, x];
    else if (turn === 270 || turn === -90) [x, y] = [y, -x];
    else if (turn === 180) [x, y] = [-x, -y];
    this.now = { roll: Math.asin(clamp(x, -1, 1)), pitch: Math.atan2(-z, -y) };
    this.active = true;
  };

  // Gir 'granted', 'denied' eller 'error'. Safari kan avvise spørsmålet etter et drag,
  // fordi det ikke regnes som et trykk. Da kan vi spørre på nytt fra en knapp.
  async ask() {
    let answer = 'error';
    try {
      answer = await DeviceOrientationEvent.requestPermission();
    } catch {
      return answer;
    }
    if (answer === 'granted') {
      // En lytter fra før tillatelsen ble gitt, får ikke nødvendigvis målinger. Start på nytt.
      this.canAsk = false;
      removeEventListener('deviceorientation', this.read);
      this.listen();
    }
    return answer;
  }

  update(dt) {
    if (!this.now) return;
    const n = this.now;
    this.base ??= { ...n };
    // Stillingen man holder telefonen i, blir sakte den nye midten
    const k = 1 - Math.exp(-dt * 0.22);
    const roll = n.roll - this.base.roll;
    const pitch = wrap(n.pitch - this.base.pitch);
    this.base.roll += roll * k;
    this.base.pitch = wrap(this.base.pitch + pitch * k);
    const s = 1 - Math.exp(-dt * 9);
    this.x += (Math.tanh(roll * 2.4) - this.x) * s;
    this.y += (Math.tanh(pitch * 2.4) - this.y) * s;
  }
}
