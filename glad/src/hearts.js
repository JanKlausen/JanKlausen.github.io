import * as THREE from 'three';
import { BOX, heartGeometry } from './world.js';
import { rng } from './util.js';

const G = 11;
const COLORS = ['#d8142b', '#ff5d6c', '#fff0e4', '#8f1026', '#ff9aa0'].map((c) => new THREE.Color(c));

// Blanke hjerter som spretter ut av esken og blir liggende på gulvet.
export class Hearts {
  constructor(max, origin) {
    this.max = max;
    this.o = origin;
    this.rand = rng(11);
    const mat = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
    this.mesh = new THREE.InstancedMesh(heartGeometry(26, 18), mat, max);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.items = [];
    this.next = 0;
    this.half = 5;
    this.scale = 1;
    this.m = new THREE.Matrix4();
    this.S = new THREE.Vector3();
    this.dq = new THREE.Quaternion();
    this.ax = new THREE.Vector3();
    this.flat = new THREE.Quaternion();
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, COLORS[i % COLORS.length]);
    this.mesh.count = 0;
  }

  reset() {
    this.items.length = 0;
    this.next = 0;
    this.mesh.count = 0;
  }

  spawn() {
    const r = this.rand;
    const a = r() * Math.PI * 2;
    const sp = 1.2 + r() * 2.6;
    const h = this.items[this.next] || (this.items[this.next] = { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3() });
    this.next = (this.next + 1) % this.max;
    h.r = (0.17 + r() * 0.15) * this.scale;
    h.p.set(this.o.x + (r() - 0.5) * 0.9, 0.5, this.o.z + (r() - 0.5) * 0.9);
    h.v.set(Math.cos(a) * sp, 7.2 + r() * 3.4, Math.sin(a) * sp * 0.8 + 0.5);
    h.w.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(14);
    h.q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6));
    h.yaw = (r() - 0.5) * 2.4;
    h.free = false;
    h.age = 0;
    h.rest = 0;
  }

  step(dt) {
    const { items, o, half } = this;
    const wall = BOX.w / 2;
    for (const h of items) {
      h.age += dt;
      if (h.rest > 0.6) continue;
      h.v.y -= G * dt;
      h.p.addScaledVector(h.v, dt);
      const lim = h.r * 0.75;
      if (!h.free && h.p.y > BOX.h + h.r) h.free = true;
      if (h.free) {
        if (h.p.y < lim) {
          h.p.y = lim;
          h.v.y = h.v.y < -0.9 ? -h.v.y * 0.42 : 0;
          h.v.x *= 0.72;
          h.v.z *= 0.72;
          h.w.multiplyScalar(0.55);
          h.low = true;
        } else h.low = h.p.y < lim + 0.02;
        // Eskens utside
        const dx = h.p.x - o.x;
        const dz = h.p.z - o.z;
        const e = wall + h.r;
        if (h.p.y < BOX.h && Math.abs(dx) < e && Math.abs(dz) < e) {
          if (e - Math.abs(dx) < e - Math.abs(dz)) {
            h.p.x = o.x + Math.sign(dx) * e;
            h.v.x = Math.sign(dx) * Math.abs(h.v.x) * 0.5;
          } else {
            h.p.z = o.z + Math.sign(dz) * e;
            h.v.z = Math.sign(dz) * Math.abs(h.v.z) * 0.5;
          }
        }
        if (Math.abs(h.p.x) > half - h.r) {
          h.p.x = Math.sign(h.p.x) * (half - h.r);
          h.v.x *= -0.5;
        }
        if (h.p.z < -0.7) { h.p.z = -0.7; h.v.z = Math.abs(h.v.z) * 0.5; }
        if (h.p.z > 4.2) { h.p.z = 4.2; h.v.z = -Math.abs(h.v.z) * 0.5; }
      } else {
        // Hold hjertet innenfor åpningen til det er ute
        const e = wall - 0.1 - h.r;
        h.p.x = o.x + Math.max(-e, Math.min(e, h.p.x - o.x));
        h.p.z = o.z + Math.max(-e, Math.min(e, h.p.z - o.z));
      }
      const w = h.w.length();
      if (w > 0.01) h.q.premultiply(this.dq.setFromAxisAngle(this.ax.copy(h.w).divideScalar(w), w * dt));
      if (h.low && h.v.lengthSq() < 0.5) {
        // Legg seg til ro, lent bakover mot kameraet
        this.flat.setFromEuler(new THREE.Euler(-0.95, 0, h.yaw, 'YXZ'));
        h.q.slerp(this.flat, Math.min(1, dt * 7));
        h.rest += h.v.lengthSq() < 0.05 ? dt : 0;
      }
    }
    // Hjerter skyver hverandre unna
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      if (!a.free) continue;
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        if (!b.free || (a.rest > 0.6 && b.rest > 0.6)) continue;
        const R = (a.r + b.r) * 0.92;
        const dx = b.p.x - a.p.x;
        const dy = b.p.y - a.p.y;
        const dz = b.p.z - a.p.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const k = ((R - d) / d) * 0.5;
        a.p.x -= dx * k; a.p.y = Math.max(a.r * 0.75, a.p.y - dy * k); a.p.z -= dz * k;
        b.p.x += dx * k; b.p.y = Math.max(b.r * 0.75, b.p.y + dy * k); b.p.z += dz * k;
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

  draw() {
    this.items.forEach((h, i) => {
      const s = h.r * 1.15 * Math.min(1, 0.3 + h.age * 4);
      this.mesh.setMatrixAt(i, this.m.compose(h.p, h.q, this.S.set(s, s, s)));
    });
    this.mesh.count = this.items.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
