import * as THREE from 'three';
import { JAR } from './world.js';
import { KINDS } from './treats.js';
import { clamp, rng } from './util.js';

export const N = 40;
const FLOOR = 0.07;
const TOP = JAR.h - 0.03;
const SIDE = JAR.r - 0.055;
const S2 = Math.SQRT1_2;
// Flatene inni glasset: retningen utover (bort fra midten, og opp) og hvor langt ut flaten ligger.
// Lokk, bunn, vegg, skulder og den runde overgangen mellom bunn og vegg.
const WALLS = [[0, 1, TOP], [0, -1, -FLOOR], [1, 0, SIDE], [0.848, 0.53, 0.848 * SIDE + 0.53 * (JAR.h - 0.3)], [S2, -S2, (SIDE - 0.14 - 0.21) * S2 + 0.14]];

// Hele nøtter inni glasset. De ligger skjult i smøret og kommer til syne når telefonen ristes.
// Regnes ut i glassets egne koordinater, så de følger med når det flyttes og snus.
export class Rattle {
  constructor(treats, gift, hit) {
    const sources = treats.meshes;
    this.treats = treats;
    this.gift = gift;
    this.hit = hit;
    this.group = new THREE.Group();
    this.meshes = sources.map((s, i) => {
      const m = new THREE.InstancedMesh(KINDS[i].geo(true), s.material, Math.ceil(N / sources.length));
      m.instanceColor = s.instanceColor;
      m.frustumCulled = false;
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
        this.treats.jar.husks.clear(i);
        this.treats.jar.chunks.clear(i);
      }
      h.bits = null;
    });
    this.left = N;
    this.all = [...this.items];
    this.shade(false);
  }

  // Knuser neste nøtt, bakfra i rekken så de knuste ikke tegnes. Bitene blir i glasset til det ryker.
  crush() {
    const i = this.left - 1;
    const h = this.items[i];
    const { gift, treats } = this;
    gift.updateMatrixWorld();
    const p = gift.localToWorld(h.p.clone());
    const q = gift.quaternion.clone().multiply(h.q);
    h.bits = treats.mash(i, KINDS[i % KINDS.length], { p, q, v: h.v }, this.size(i) * gift.scale.x, 1, treats.jar);
    const back = gift.quaternion.clone().invert();
    for (const bit of h.bits) {
      bit.held = true;
      const v = bit.v.clone().applyQuaternion(back).multiplyScalar(0.5).add(h.v);
      const { R, off } = bit;
      this.all.push({ bit, p: gift.worldToLocal(bit.p.clone()), q: back.clone().multiply(bit.q), v, w: bit.w.clone(), r: h.r * 0.52, R: R / gift.scale.x, off: off / gift.scale.x, a: new THREE.Vector3() });
    }
    this.all.splice(this.all.indexOf(h), 1);
    this.left--;
    return h;
  }

  shade(on) {
    this.treats.jar.husks.shade(on);
    this.treats.jar.chunks.shade(on);
  }

  // Bitene ligger ikke i glassets gruppe, så de må følge det. Kalles når glasset har fått plassen sin.
  follow() {
    if (this.left === N) return;
    const { gift, treats } = this;
    gift.updateMatrixWorld();
    for (const h of this.all) {
      if (!h.bit) continue;
      gift.localToWorld(h.bit.p.copy(h.p));
      h.bit.q.copy(gift.quaternion).multiply(h.q);
    }
    treats.jar.husks.moved = treats.jar.chunks.moved = true;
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
    const dy = b.p.y - a.p.y;
    if (dy > R || dy < -R) return;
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
    for (const h of all) if (h.bit) h.a.copy(h.bit.n).applyQuaternion(h.q);
    for (let s = 0; s < steps; s++) {
      for (const h of all) {
        h.v.addScaledVector(f, k).multiplyScalar(0.998).clampLength(0, 13);
        h.p.addScaledVector(h.v, k);
      }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) this.touch(all[i], all[j]);
      for (const h of all) {
        for (const [out, up, far] of WALLS) {
          // En halv nøtt er en halvkule: midten av hele nøtta ligger off bak biten, og a er veien ut gjennom hvelvet
          const x = h.bit ? h.p.x - h.a.x * h.off : h.p.x;
          const y = h.bit ? h.p.y - h.a.y * h.off : h.p.y;
          const z = h.bit ? h.p.z - h.a.z * h.off : h.p.z;
          const d = Math.hypot(x, z) || 1e-6;
          n.set((-x / d) * out, -up, (-z / d) * out);
          let reach = h.r;
          if (h.bit) {
            const k = h.a.dot(n);
            reach = k < 0 ? h.R : h.R * Math.sqrt(Math.max(0, 1 - k * k));
          }
          // Litt klaring for bitene, så smøret dekker dem når det stiger
          const deep = d * out + y * up + reach - far + (h.bit ? 0.02 : 0);
          if (deep > 0) this.wall(h, deep);
        }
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
    this.items.slice(0, this.left).forEach((h, i) => {
      const s = this.size(i);
      this.meshes[i % k].setMatrixAt(Math.floor(i / k), this.m.compose(h.p, h.q, this.S.set(s, s, s)));
    });
    this.meshes.forEach((m, j) => {
      m.count = Math.max(0, Math.ceil((this.left - j) / k));
      m.instanceMatrix.needsUpdate = true;
    });
  }
}
