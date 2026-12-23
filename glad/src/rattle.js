import * as THREE from 'three';
import { JAR } from './world.js';
import { KINDS } from './treats.js';
import { clamp, lerp, rng } from './util.js';

export const N = 40;
const FLOOR = 0.07;
const TOP = JAR.h - 0.03;

// Hele nøtter inni glasset. De ligger skjult i smøret og kommer til syne når telefonen ristes.
// Regnes ut i glassets egne koordinater, så de følger med når det flyttes og snus.
export class Rattle {
  constructor(sources, hit) {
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
    this.f.set(0, -11, 0);
    for (let i = 0; i < 90; i++) this.step(1 / 60);
    this.loud = 0;
    this.draw();
  }

  // Støt mot glass, bunn eller lokk. n peker innover.
  wall(h, depth) {
    const { n, t } = this;
    h.p.addScaledVector(n, depth);
    const vn = h.v.dot(n);
    if (vn < 0) {
      h.v.addScaledVector(n, -vn * (vn < -0.8 ? 1.45 : 1));
      this.loud = Math.max(this.loud, -vn);
    }
    h.v.multiplyScalar(0.985);
    h.w.lerp(t.crossVectors(n, h.v).divideScalar(h.r), 0.25);
  }

  step(dt) {
    const { items, f, n } = this;
    const steps = Math.max(1, Math.round(dt / 0.0056));
    const k = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const h of items) {
        h.v.addScaledVector(f, k).multiplyScalar(0.998).clampLength(0, 13);
        h.p.addScaledVector(h.v, k);
      }
      for (let i = 0; i < N; i++) {
        const a = items[i];
        for (let j = i + 1; j < N; j++) {
          const b = items[j];
          const R = a.r + b.r;
          n.subVectors(b.p, a.p);
          const d2 = n.lengthSq();
          if (d2 >= R * R || d2 < 1e-8) continue;
          const d = Math.sqrt(d2);
          n.divideScalar(d);
          a.p.addScaledVector(n, (d - R) * 0.45);
          b.p.addScaledVector(n, (R - d) * 0.45);
          const vn = (b.v.x - a.v.x) * n.x + (b.v.y - a.v.y) * n.y + (b.v.z - a.v.z) * n.z;
          if (vn >= 0) continue;
          const J = vn * (vn < -0.8 ? 0.68 : 0.5);
          a.v.addScaledVector(n, J);
          b.v.addScaledVector(n, -J);
          a.w.multiplyScalar(0.97);
          b.w.multiplyScalar(0.97);
          this.loud = Math.max(this.loud, -vn * 0.6);
        }
      }
      for (const h of items) {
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
    for (const h of items) {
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
      this.meshes[i % k].setMatrixAt(Math.floor(i / k), this.m.compose(h.p, h.q, this.S.set(s, s, s)));
    });
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
