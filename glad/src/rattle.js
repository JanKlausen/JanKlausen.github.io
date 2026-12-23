import * as THREE from 'three';
import { JAR } from './world.js';
import { KINDS } from './treats.js';
import { clamp, lerp, rng } from './util.js';

export const N = 40;
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const FLOOR = 0.07;
const TOP = JAR.h - 0.03;

// Hele nøtter inni glasset. De ligger skjult i smøret og kommer til syne når telefonen ristes.
// Regnes ut i glassets egne koordinater, så de følger med når det flyttes og snus.
export class Rattle {
  constructor(treats, gift, hit) {
    const sources = treats.meshes;
    this.treats = treats;
    this.gift = gift;
    this.hit = hit;
    this.group = new THREE.Group();
    this.meshes = sources.map((s) => {
      const m = new THREE.InstancedMesh(s.geometry, s.material, Math.ceil(N / sources.length));
      m.instanceColor = s.instanceColor;
      m.frustumCulled = false;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    });
    const r = rng(5);
    this.items = Array.from({ length: N }, (_, i) => {
      const a = i * 2.4;
      const d = 0.6 * Math.sqrt(r());
      return {
        r: 0.17 + r() * 0.03,
        p: new THREE.Vector3(Math.cos(a) * d, 0.25 + (i / N) * 1.2, Math.sin(a) * d),
        v: new THREE.Vector3(),
        w: new THREE.Vector3(),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
      };
    });
    this.f = new THREE.Vector3();
    this.n = new THREE.Vector3();
    this.t = new THREE.Vector3();
    this.dq = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.S = new THREE.Vector3();
    this.loud = 0;
    this.whole();
    this.f.set(0, -11, 0);
    for (let i = 0; i < 90; i++) this.step(1 / 60);
    this.loud = 0;
    this.draw();
  }

  // Alle nøtter hele igjen
  whole() {
    this.items.forEach((h, i) => {
      if (h.bits) {
        this.treats.husks.clear(this.treats.max + i);
        this.treats.chunks.clear(this.treats.max + i);
      }
      h.bits = null;
    });
    this.left = N;
    this.all = [...this.items];
    this.cell = 0.42;
  }

  // Knuser den nøtta som slår hardest akkurat nå. Bitene blir i glasset til det ryker.
  crush() {
    let best = -1;
    let top = -1;
    this.items.forEach((h, i) => {
      if (!h.bits && h.v.lengthSq() > top) [best, top] = [i, h.v.lengthSq()];
    });
    if (best < 0) return null;
    const h = this.items[best];
    const { gift, treats } = this;
    gift.updateMatrixWorld();
    const p = gift.localToWorld(h.p.clone());
    const q = gift.quaternion.clone().multiply(h.q);
    h.bits = treats.mash(treats.max + best, KINDS[best % KINDS.length], { p, q, v: h.v }, this.size(best) * gift.scale.x, 1);
    const back = gift.quaternion.clone().invert();
    const crumbs = h.bits.length - 3;
    h.bits.forEach((bit, k) => {
      bit.held = true;
      const husk = h.bits.length > 7 && k < 5;
      const v = bit.v.clone().applyQuaternion(back).multiplyScalar(0.5).add(h.v);
      this.all.push({
        bit, p: gift.worldToLocal(bit.p.clone()), q: back.clone().multiply(bit.q), v, w: bit.w.clone(), r: h.r * (k >= crumbs ? 0.14 : husk ? 0.34 : 0.42), crumb: k >= crumbs,
      });
    });
    this.all.splice(this.all.indexOf(h), 1);
    this.left--;
    if (!this.left) this.cell = 0.18;
    return h;
  }

  // Bitene tegnes sammen med dem på bordet, så de må følge glasset. Kalles når glasset har fått plassen sin.
  follow() {
    if (this.left === N) return;
    const { gift, treats } = this;
    gift.updateMatrixWorld();
    for (const h of this.all) {
      if (!h.bit) continue;
      gift.localToWorld(h.bit.p.copy(h.p));
      h.bit.q.copy(gift.quaternion).multiply(h.q);
    }
    treats.husks.moved = treats.chunks.moved = true;
  }

  // Alle par som er nær nok til å støte sammen, funnet med et rutenett
  pairs(hit) {
    const { all, cell } = this;
    const at = (v) => Math.floor(v / cell) + 8;
    const grid = (this.grid ??= new Map());
    grid.clear();
    for (const h of all) {
      if (h.crumb) continue;
      const [x, y, z] = [at(h.p.x), at(h.p.y), at(h.p.z)];
      for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
          for (let k = -1; k < 2; k++) {
            const list = grid.get((x + i) * 1024 + (y + j) * 32 + z + k);
            if (list) for (const o of list) hit(o, h);
          }
        }
      }
      const key = x * 1024 + y * 32 + z;
      const own = grid.get(key);
      if (own) own.push(h);
      else grid.set(key, [h]);
    }
  }

  // Støt mot glass, bunn eller lokk. n peker innover.
  wall(h, depth) {
    const { n, t } = this;
    h.p.addScaledVector(n, depth);
    const vn = h.v.dot(n);
    if (vn < 0) {
      h.v.addScaledVector(n, -vn * (vn < -0.8 ? 1.45 : 1));
      this.loud = Math.max(this.loud, h.bit ? -vn * 0.6 : -vn);
    }
    h.v.multiplyScalar(0.985);
    h.w.lerp(t.crossVectors(n, h.v).divideScalar(h.r), 0.25);
  }

  touch = (a, b) => {
    const { n } = this;
    const R = a.r + b.r;
    n.subVectors(b.p, a.p);
    const d2 = n.lengthSq();
    if (d2 >= R * R || d2 < 1e-8) return;
    const d = Math.sqrt(d2);
    n.divideScalar(d);
    // En hel nøtt flytter seg lite når en bit treffer den
    const k = a.r ** 3 / (a.r ** 3 + b.r ** 3);
    a.p.addScaledVector(n, (d - R) * 0.9 * (1 - k));
    b.p.addScaledVector(n, (R - d) * 0.9 * k);
    const vn = (b.v.x - a.v.x) * n.x + (b.v.y - a.v.y) * n.y + (b.v.z - a.v.z) * n.z;
    if (vn >= 0) return;
    const J = vn * (vn < -0.8 ? 1.36 : 1);
    a.v.addScaledVector(n, J * (1 - k));
    b.v.addScaledVector(n, -J * k);
    a.w.multiplyScalar(0.97);
    b.w.multiplyScalar(0.97);
    this.loud = Math.max(this.loud, -vn * (a.bit || b.bit ? 0.35 : 0.6));
  };

  step(dt) {
    const { all, f, n } = this;
    const steps = Math.max(1, Math.round(dt / (this.left ? 0.0056 : 0.0083)));
    const k = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const h of all) {
        h.v.addScaledVector(f, k).multiplyScalar(0.998).clampLength(0, 13);
        h.p.addScaledVector(h.v, k);
      }
      this.pairs(this.touch);
      for (const h of all) {
        const up = h.p.y + h.r - TOP;
        if (up > 0) { n.set(0, -1, 0); this.wall(h, up); }
        const down = FLOOR + h.r - h.p.y;
        if (down > 0) { n.set(0, 1, 0); this.wall(h, down); }
        // Glasset smalner inn mot halsen
        const R = lerp(JAR.r - 0.05, JAR.neck - 0.05, clamp((h.p.y - JAR.h + 0.36) / 0.3)) - h.r;
        const d = Math.hypot(h.p.x, h.p.z);
        if (d > R) { n.set(-h.p.x / d, 0, -h.p.z / d); this.wall(h, d - R); }
      }
    }
    for (const h of all) {
      const w = h.w.length();
      if (w > 0.05) h.q.premultiply(this.dq.setFromAxisAngle(this.t.copy(h.w).divideScalar(w), Math.min(w, 25) * dt));
    }
  }

  // force er kraften nøttene kjenner, i glassets koordinater
  update(dt, force) {
    if (!dt) return;
    this.f.copy(force);
    this.loud = 0;
    this.step(dt);
    if (this.loud > 1.1) this.hit(clamp(this.loud / 9));
    this.draw();
  }

  // Skallnøttene har radius 0.88 i modellen, de andre er litt mindre
  size(i) {
    return this.items[i].r / (KINDS[i % KINDS.length].size ?? 0.88);
  }

  draw() {
    const k = this.meshes.length;
    this.items.forEach((h, i) => {
      const s = this.size(i);
      this.meshes[i % k].setMatrixAt(Math.floor(i / k), h.bits ? NONE : this.m.compose(h.p, h.q, this.S.set(s, s, s)));
    });
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
