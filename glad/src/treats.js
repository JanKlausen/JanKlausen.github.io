import * as THREE from 'three';
import { JAR, halfNut, lacquer, shellTexture, slope } from './world.js';
import { Heap } from './heap.js';
import { chunks, halves, husks } from './shell.js';
import { clamp, rng } from './util.js';

const G = 11;
// fine er til nøttene inni glasset, som vises på nært hold
const ball = (fine) => new THREE.SphereGeometry(0.88, fine ? 32 : 26, fine ? 20 : 16);
export const KINDS = [
  { geo: ball, map: shellTexture, lean: -0.5, spin: 3, sit: 1, colors: ['#ffffff', '#e8d6c6', '#fff1dd'] },
  { geo: (fine) => (fine ? halfNut(36, 9) : halfNut(24, 8)), lean: -0.75, spin: 0.35, sit: 0.8, paint: true, colors: ['#ffffff'] },
  { geo: (fine) => new THREE.SphereGeometry(0.66, fine ? 30 : 22, fine ? 18 : 14).scale(1, 0.93, 1), lean: 0, spin: 1, sit: 0.72, size: 0.66, colors: ['#f3e2bf', '#ead2a4', '#f7ead0'] },
  { geo: ball, map: shellTexture, lean: 0.4, spin: 3, sit: 1, colors: ['#f0ddcb', '#ffffff'] },
];

const BARE = KINDS[2];
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

// Macadamianøtter som drysser ned og blir liggende rundt glasset. De med skall sprekker når de treffer bordet.
export class Treats {
  constructor(max, origin, inside) {
    this.max = max;
    this.o = origin;
    this.rand = rng(11);
    this.group = new THREE.Group();
    this.meshes = KINDS.map(({ geo, map, colors, paint }) => {
      const mat = lacquer('#fff', map?.());
      mat.vertexColors = !!paint;
      mat.roughness = 0.5;
      mat.clearcoat = 0.25;
      mat.clearcoatRoughness = 0.4;
      const m = new THREE.InstancedMesh(geo(), mat, Math.ceil(max / KINDS.length));
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, new THREE.Color(colors[i % colors.length]));
      m.count = 0;
      this.group.add(m);
      return m;
    });
    // Kjernene som kommer frem når skallet ryker, med samme plass i rekken som nøtta
    this.bare = new THREE.InstancedMesh(BARE.geo(), this.meshes[2].material, max / 2);
    this.bare.castShadow = this.bare.receiveShadow = true;
    this.bare.frustumCulled = false;
    for (let i = 0; i < max / 2; i++) this.bare.setColorAt(i, new THREE.Color(BARE.colors[i % BARE.colors.length]));
    this.bare.count = 0;
    this.husks = husks(this.meshes[0].material, max, origin);
    this.chunks = chunks(this.meshes[2].material, max, origin);
    // Til nøttene inni glasset
    this.jar = halves(this.meshes[0].material, this.meshes[2].material, inside, origin);
    this.splinters = [this.husks, this.chunks, this.jar.husks, this.jar.chunks];
    this.group.add(this.bare, ...this.splinters.map((s) => s.group));
    this.heap = origin.heap = new Heap(this.meshes[2].material, this.meshes[0].material, this.meshes[1].material, BARE.size);
    this.group.add(this.heap.group);
    this.items = [];
    this.next = 0;
    this.half = 5;
    this.scale = 1;
    this.top = 10;
    this.m = new THREE.Matrix4();
    this.S = new THREE.Vector3();
    this.dq = new THREE.Quaternion();
    this.ax = new THREE.Vector3();
    this.flat = new THREE.Quaternion();
    this.tint = new THREE.Color();
  }

  reset() {
    this.items.length = 0;
    this.next = 0;
    for (const m of this.meshes) m.count = 0;
    this.bare.count = 0;
    for (const s of this.splinters) s.reset();
    this.heap.reset(this.half);
    this.moved = true;
  }

  // Den eldste nøtta blir en del av haugen, så plassen kan brukes på nytt
  settle(h) {
    if (h.rest <= 0.6) {
      // Midt i et hopp, så den legges ned først
      h.p.y = Math.max(h.r * h.sit + slope(h.p.z), this.heap.rest(h.p.x, h.p.z));
      h.q.copy(this.lie(h));
    }
    const k = h.i % this.meshes.length;
    const mesh = h.cracked ? this.bare : this.meshes[k];
    const at = Math.floor(h.i / this.meshes.length);
    mesh.getColorAt(h.cracked ? at * 2 + (k ? 1 : 0) : at, this.tint);
    this.heap.add(h, k === 1, h.r * 1.15, this.tint, this.husks.nuts[h.i]);
  }

  // Er alle plassene fortsatt i lufta, blir det ingen ny nøtt
  spawn() {
    const r = this.rand;
    const old = this.items[this.next];
    if (old && !old.crushed) {
      if (old.rest <= 0.6 && old.age < 5) return;
      this.settle(old);
    }
    this.moved = true;
    const h = this.items[this.next] || (this.items[this.next] = { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3() });
    const kind = this.next % KINDS.length;
    Object.assign(h, KINDS[kind]);
    h.i = this.next;
    h.shell = KINDS[kind].map === shellTexture;
    h.cracked = h.crushed = false;
    this.husks.clear(h.i);
    this.chunks.clear(h.i);
    this.next = (this.next + 1) % this.max;
    h.r = (0.18 + r() * 0.06) * this.scale;
    h.p.set((r() * 2 - 1) * this.half * 0.85, this.top + r() * 3, -0.4 + r() * 4);
    h.v.set((r() - 0.5) * 1.2, -2 - r() * 2, (r() - 0.5) * 0.8);
    h.w.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(10);
    h.q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6));
    h.yaw = (r() - 0.5) * 2.4;
    h.age = 0;
    h.rest = 0;
  }

  // Hele nøtta går i stykker. slot er plassen til bitene, h er hvor nøtta er og size størrelsen.
  mash(slot, kind, h, size, power, into = this) {
    const n = KINDS.indexOf(kind);
    const bits = kind === BARE || h.cracked ? [] : into.husks.burst(slot, h, size, this.tint.set(kind.colors[0]), power);
    return bits.concat(into.chunks.burst(slot, h, size, this.tint.set(BARE.colors[(slot + n) % BARE.colors.length]), power));
  }

  // Trykkbølgen når glasset sprenges knuser nøttene på bordet
  crush(h) {
    if (h.crushed) return;
    this.mash(h.i, KINDS[h.i % KINDS.length], h, h.r * 1.15, 0.7);
    h.crushed = true;
    this.moved = true;
    this.crackle?.(0.5, h.p.x);
  }

  // Skallet ryker og kjernen spretter videre
  crack(h, power) {
    const n = this.meshes.length;
    this.meshes[h.i % n].getColorAt(Math.floor(h.i / n), this.tint);
    this.husks.burst(h.i, h, h.r * 1.15, this.tint, power);
    h.shell = false;
    h.cracked = true;
    h.sit = BARE.sit;
    h.lean = BARE.lean;
    h.spin = BARE.spin;
    this.crackle?.(power, h.p.x);
  }

  // Et dunk i bordet får nøttene til å hoppe
  kick(power) {
    for (const s of this.splinters) s.kick(power);
    this.moved = true;
    for (const h of this.items) {
      if (h.crushed || h.p.y > Math.max(h.r + slope(h.p.z), this.heap.rest(h.p.x, h.p.z)) + h.r * 0.5) continue;
      const k = power * (0.4 + Math.random() * 0.6);
      h.rest = 0;
      h.v.y += 2.6 * k;
      h.v.x += (Math.random() - 0.5) * 1.6 * k;
      h.v.z += (Math.random() - 0.5) * 1.2 * k;
      h.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9 * k);
    }
  }

  // Slik ligger den i ro, lent bakover mot kameraet
  lie(h) {
    return this.flat.setFromEuler(new THREE.Euler(h.lean, h.yaw * h.spin, h.yaw * 0.4, 'YXZ'));
  }

  hop(h, speed) {
    h.rest = 0;
    h.v.y = speed;
    h.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(speed * 4);
  }

  // Nøttene under fingeren hopper
  poke(ray) {
    for (const h of this.items) if (!h.crushed && h.rest > 0.6 && ray.distanceToPoint(h.p) < h.r + 0.2) this.hop(h, 2.4);
  }

  // Lokket er en tykk skive som står på skrå. Nøttene preller av den nærmeste siden.
  dodge(h, { p, n, r, thick }, dt) {
    const off = this.ax.subVectors(h.p, p);
    const deep = off.dot(n);
    const flat = thick + h.r - Math.abs(deep);
    if (flat <= 0) return;
    off.addScaledVector(n, -deep);
    const out = off.length();
    const edge = r + h.r - out;
    if (edge <= 0) return;
    let push = flat;
    if (edge < flat) {
      push = edge;
      off.divideScalar(out);
    } else off.copy(n).multiplyScalar(Math.sign(deep) || 1);
    h.p.addScaledVector(off, Math.min(push, 0.03));
    const v = h.v.dot(off);
    if (v < 0) h.v.addScaledVector(off, -1.3 * v);
    // Ingen blir hengende i kilen mellom glasset og lokket
    h.v.z += (h.p.z < p.z ? -3 : 3) * dt;
  }

  step(dt) {
    const { items, o, half, heap } = this;
    for (const s of this.splinters) s.step(dt, half);
    for (const h of items) {
      if (h.crushed) continue;
      h.age += dt;
      if (h.rest > 0.6) continue;
      this.moved = true;
      h.v.y -= G * dt;
      h.p.addScaledVector(h.v, dt);
      const pile = heap.rest(h.p.x, h.p.z);
      const lim = Math.max(h.r * h.sit + slope(h.p.z), pile);
      if (h.p.y < lim) {
        h.p.y = lim;
        if (pile) {
          // Triller ned i gropene i haugen
          const e = 0.06;
          const slip = 9 * dt * clamp(2.4 - h.age * 0.5); // til den finner roen
          h.v.x -= clamp((heap.rest(h.p.x + e, h.p.z) - heap.rest(h.p.x - e, h.p.z)) / (2 * e), -2, 2) * slip;
          h.v.z -= clamp((heap.rest(h.p.x, h.p.z + e) - heap.rest(h.p.x, h.p.z - e)) / (2 * e), -2, 2) * slip;
        }
        const power = Math.min(1, -h.v.y / 12);
        if (h.shell) this.crack(h, power);
        else if (h.v.y < -1.5) this.hit?.(power, h.p.x);
        h.v.y = h.v.y < -0.9 ? -h.v.y * 0.32 : 0;
        h.v.x *= 0.7;
        h.v.z *= 0.7;
        h.w.multiplyScalar(0.5);
        h.low = true;
      } else h.low = h.p.y < lim + 0.02;
      // Glasset er en sylinder
      const dx = h.p.x - o.x;
      const dz = h.p.z - o.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const e = JAR.r * JAR.scale + h.r;
      if (!o.gone && d < e && h.p.y < JAR.h * JAR.scale + 0.35 + h.r) {
        const n = (h.v.x * dx + h.v.z * dz) / d;
        const k = Math.max(0.6, Math.abs(n) * 0.5) - n;
        h.v.x += (dx / d) * k;
        h.v.z += (dz / d) * k;
        if (h.p.y > JAR.h * JAR.scale && h.v.y < 0) h.v.y *= -0.35;
        else {
          h.p.x = o.x + (dx / d) * e;
          h.p.z = o.z + (dz / d) * e;
        }
      }
      if (o.lid && !o.gone) this.dodge(h, o.lid, dt);
      if (Math.abs(h.p.x) > half - h.r) {
        h.p.x = Math.sign(h.p.x) * (half - h.r);
        h.v.x *= -0.5;
      }
      if (h.p.z < -0.7) { h.p.z = -0.7; h.v.z = Math.abs(h.v.z) * 0.5; }
      if (h.p.z > 4.2) { h.p.z = 4.2; h.v.z = -Math.abs(h.v.z) * 0.5; }
      const w = h.w.length();
      if (w > 0.01) h.q.premultiply(this.dq.setFromAxisAngle(this.ax.copy(h.w).divideScalar(w), w * dt));
      if (h.low && h.v.lengthSq() < 0.5) {
        h.q.slerp(this.lie(h), Math.min(1, dt * 7));
        h.rest += h.v.lengthSq() < 0.05 ? dt : 0;
      }
    }
    // Tingene skyver hverandre unna
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      if (a.crushed) continue;
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        if (b.crushed || (a.rest > 0.6 && b.rest > 0.6)) continue;
        const R = (a.r + b.r) * 0.92;
        const dx = b.p.x - a.p.x;
        const dy = b.p.y - a.p.y;
        const dz = b.p.z - a.p.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const k = ((R - d) / d) * 0.5;
        a.p.x -= dx * k; a.p.y = Math.max(a.r * a.sit, a.p.y - dy * k); a.p.z -= dz * k;
        b.p.x += dx * k; b.p.y = Math.max(b.r * b.sit, b.p.y + dy * k); b.p.z += dz * k;
        const vn = ((b.v.x - a.v.x) * dx + (b.v.y - a.v.y) * dy + (b.v.z - a.v.z) * dz) / d2;
        if (vn < 0) {
          const q = vn * 0.65;
          a.v.x += dx * q; a.v.y += dy * q; a.v.z += dz * q;
          b.v.x -= dx * q; b.v.y -= dy * q; b.v.z -= dz * q;
          if (vn < -1) a.rest = b.rest = 0;
        }
      }
    }
  }

  // Hvor alt som ligger på bordet, treffer det
  spots(contact) {
    for (const h of this.items) if (!h.crushed) contact.add(h.p, h.r * (h.shell ? 1 : 0.8));
    for (const s of this.splinters) s.spots(contact);
  }

  // Sier fra om noe har flyttet på seg
  draw() {
    let moved = this.moved;
    for (const s of this.splinters) moved = s.draw() || moved;
    // Ligger alt stille, er det ingenting nytt å sende til skjermkortet
    if (!this.moved) return moved;
    this.moved = false;
    const n = this.meshes.length;
    const used = this.meshes.map(() => 0);
    let bare = 0;
    this.items.forEach((h, i) => {
      const s = h.r * 1.15 * Math.min(1, 0.3 + h.age * 4);
      this.m.compose(h.p, h.q, this.S.set(s, s, s));
      const k = i % n;
      const at = Math.floor(i / n);
      const whole = !h.cracked && !h.crushed;
      this.meshes[k].setMatrixAt(at, whole ? this.m : NONE);
      if (whole) used[k] = at + 1;
      if (KINDS[k].map !== shellTexture) return;
      // To av fire slag har skall, så kjernene får annenhver plass
      const slot = at * 2 + (k ? 1 : 0);
      const seen = h.cracked && !h.crushed;
      this.bare.setMatrixAt(slot, seen ? this.m : NONE);
      if (seen) bare = Math.max(bare, slot + 1);
    });
    this.meshes.forEach((m, k) => {
      m.count = used[k];
      m.instanceMatrix.needsUpdate = true;
    });
    this.bare.count = bare;
    this.bare.instanceMatrix.needsUpdate = true;
    return true;
  }
}
