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
    // Risting: jerk er kraften ting i telefonen kjenner utenom tyngden (m/s²), energy er hvor mye det ristes
    this.down = { x: 0, y: -1, z: 0 };
    this.jerk = { x: 0, y: 0, z: 0 };
    this.energy = 0;
    this.canShake = false;
    this.slow = null;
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
    addEventListener('devicemotion', this.feel);
  }

  // Gjør telefonens akser om til skjermens når den holdes på siden
  toScreen({ x, y, z }) {
    const turn = screen.orientation?.angle ?? window.orientation ?? 0;
    if (turn === 90) return { x: -y, y: x, z };
    if (turn === 270 || turn === -90) return { x: y, y: -x, z };
    if (turn === 180) return { x: -x, y: -y, z };
    return { x, y, z };
  }

  feel = (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    const m = this.toScreen(a);
    const dt = clamp((e.timeStamp - (this.felt ?? e.timeStamp)) / 1000, 0, 0.05);
    this.felt = e.timeStamp;
    const s = (this.slow ??= { ...m });
    const k = 1 - Math.exp(-dt * 3);
    for (const i of ['x', 'y', 'z']) s[i] += (m[i] - s[i]) * k;
    // iPhone og Android bruker motsatt fortegn. Tyngderetningen avgjør hvilket det er.
    const d = this.down;
    if (this.now) {
      const same = s.x * d.x + s.y * d.y + s.z * d.z;
      if (Math.abs(same) > 4) this.sign = Math.sign(same);
    }
    const f = this.sign ?? -1;
    this.jerk = { x: (m.x - s.x) * f, y: (m.y - s.y) * f, z: (m.z - s.z) * f };
    this.energy += Math.max(0, Math.hypot(this.jerk.x, this.jerk.y, this.jerk.z) - 7) * dt;
    this.canShake = true;
  };

  read = (e) => {
    if (e.beta === null || e.gamma === null) return;
    const b = e.beta * D;
    const g = e.gamma * D;
    const { x, y, z } = (this.down = this.toScreen({ x: Math.cos(b) * Math.sin(g), y: -Math.sin(b), z: -Math.cos(b) * Math.cos(g) }));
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
      removeEventListener('devicemotion', this.feel);
      // Samme tillatelse gjelder begge, så dette gir ikke et nytt spørsmål
      window.DeviceMotionEvent?.requestPermission?.().catch(() => {});
      this.listen();
    }
    return answer;
  }

  update(dt) {
    this.energy = Math.min(3, this.energy * Math.exp(-dt * 2.2));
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
