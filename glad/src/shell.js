import * as THREE from 'three';
import { JAR } from './world.js';
import { clamp, rng, smooth } from './util.js';

const R = 0.95;
const THICK = 0.13;
const UP = new THREE.Vector3(0, 1, 0);

// Skallet på nøtta over i-en, delt i ujevne biter som passer helt sammen til det sprekker
function shards(count) {
  const r = rng(21);
  const seeds = Array.from({ length: count }, (_, i) => {
    const y = 1 - ((i + 0.5) / count) * 2;
    const a = i * 2.39996 + (r() - 0.5) * 0.9;
    const k = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(a) * k, y + (r() - 0.5) * 0.25, Math.sin(a) * k).normalize();
  });
  const ball = new THREE.IcosahedronGeometry(1, 14).attributes.position;
  const parts = seeds.map(() => []);
  const mid = new THREE.Vector3();
  for (let i = 0; i < ball.count; i += 3) {
    const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(ball, i + k));
    mid.copy(t[0]).add(t[1]).add(t[2]).normalize();
    let best = 0;
    // Litt uro i avstanden gir takkete bruddkanter
    const wobble = Math.sin(mid.x * 11) * Math.sin(mid.y * 13 + 1) * Math.sin(mid.z * 9 + 2) * 0.05;
    let far = -9;
    seeds.forEach((s, k) => {
      const d = s.dot(mid) + (k % 2 ? wobble : -wobble);
      if (d > far) [far, best] = [d, k];
    });
    parts[best].push(t);
  }
  // Trekantene gir sagtakker. Jevn ut bruddlinjene, likt for bitene på hver side.
  const key = (v) => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
  const points = new Map();
  parts.forEach((tris, part) => tris.forEach((t) => t.forEach((v, i) => {
    const k = key(v);
    if (!points.has(k)) points.set(k, { v: v.clone(), parts: new Set(), near: new Map() });
    const p = points.get(k);
    p.parts.add(part);
    t[i] = p.v;
    for (const o of [t[(i + 1) % 3], t[(i + 2) % 3]]) p.near.set(key(o), 1);
  })));
  const rim = [...points.values()].filter((p) => p.parts.size > 1);
  for (const p of rim) p.next = [...p.near.keys()].map((k) => points.get(k)).filter((o) => o.parts.size > 1 && [...o.parts].filter((n) => p.parts.has(n)).length > 1);
  for (let n = 0; n < 3; n++) {
    for (const p of rim) {
      p.to = p.v.clone().multiplyScalar(2);
      for (const o of p.next) p.to.addScaledVector(o.v, 2 / Math.max(1, p.next.length));
      p.to.normalize();
    }
    for (const p of rim) p.v.copy(p.to);
  }
  return parts.filter((p) => p.length).map((tris) => {
    const pos = [];
    const nor = [];
    const uv = [];
    const col = [];
    const centre = new THREE.Vector3();
    tris.forEach((t) => t.forEach((v) => centre.add(v)));
    centre.normalize().multiplyScalar(R - THICK / 2);
    const put = (v, rad, n, u, c) => {
      pos.push(v.x * rad - centre.x, v.y * rad - centre.y, v.z * rad - centre.z);
      nor.push(n.x, n.y, n.z);
      uv.push(...u);
      col.push(...c);
    };
    const edges = new Map();
    const plain = [0.75, 0.9];
    const inside = [1.15, 1.2, 1.2];
    for (const t of tris) {
      // Samme kart som på den hele kula
      const us = t.map((v) => [(Math.atan2(v.z, -v.x) / (Math.PI * 2) + 1) % 1, 1 - Math.acos(clamp(v.y, -1, 1)) / Math.PI]);
      if (Math.max(...us.map((u) => u[0])) - Math.min(...us.map((u) => u[0])) > 0.5) us.forEach((u) => u[0] < 0.5 && (u[0] += 1));
      t.forEach((v, i) => put(v, R, v, us[i], [1, 1, 1]));
      [2, 1, 0].forEach((i) => put(t[i], R - THICK, t[i].clone().negate(), plain, inside));
      for (let i = 0; i < 3; i++) {
        const a = t[i];
        const b = t[(i + 1) % 3];
        const back = `${key(b)}|${key(a)}`;
        if (edges.has(back)) edges.delete(back);
        else edges.set(`${key(a)}|${key(b)}`, [a, b]);
      }
    }
    for (const [a, b] of edges.values()) {
      const n = b.clone().sub(a).cross(a).normalize();
      const q = [[a, R], [a, R - THICK], [b, R], [b, R], [a, R - THICK], [b, R - THICK]];
      for (const [v, rad] of q) put(v, rad, n, plain, [1.35, 1.4, 1.35]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return { g, centre };
  });
}

export class Shell {
  constructor(material, jarPos) {
    const mat = material.clone();
    mat.vertexColors = true;
    mat.side = THREE.DoubleSide;
    this.jar = jarPos;
    this.group = new THREE.Group();
    this.rand = rng(9);
    this.bits = shards(12).map(({ g, centre }) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      return {
        mesh, centre, n: centre.clone().normalize(), v: new THREE.Vector3(), w: new THREE.Vector3(),
        flat: new THREE.Quaternion(), rest: 0,
      };
    });
    this.dq = new THREE.Quaternion();
    this.tmp = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.free = false;
    this.group.visible = false;
  }

  // Skallet sitter på nøtta. open fra 0 til 1 er hvor mye det har slått sprekker.
  hold(nut, open) {
    this.group.visible = true;
    const s = nut.scale.x;
    this.bits.forEach(({ mesh, centre, n }, i) => {
      const gap = smooth((i % 4) * 0.18, 0.55 + (i % 4) * 0.15, open) * 0.075;
      mesh.position.copy(centre).addScaledVector(n, gap).multiplyScalar(s).applyQuaternion(nut.quaternion).add(nut.position);
      mesh.quaternion.copy(nut.quaternion);
      mesh.scale.setScalar(s);
    });
  }

  burst(nut) {
    this.free = true;
    const r = this.rand;
    for (const b of this.bits) {
      const out = this.tmp.copy(b.n).applyQuaternion(nut.quaternion);
      const k = 3.4 + r() * 2.6;
      b.v.copy(out).multiplyScalar(k);
      b.v.y += 2.2 + r() * 1.6;
      b.v.z = Math.abs(b.v.z) * 0.8 + 0.6 + r() * 1.5;
      b.w.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(26);
      // Blir liggende som små skåler eller hvelv
      b.flat.setFromUnitVectors(b.n, this.tmp.set((r() - 0.5) * 0.5, r() > 0.45 ? -1 : 1, (r() - 0.5) * 0.5).normalize());
      b.flat.premultiply(this.dq.setFromAxisAngle(UP, r() * 6));
      b.rest = 0;
    }
  }

  step(dt, half) {
    if (!this.free) return;
    const e = JAR.r * JAR.scale + 0.16;
    for (const b of this.bits) {
      if (b.rest > 0.8) continue;
      const p = b.mesh.position;
      b.v.y -= 11 * dt;
      b.v.multiplyScalar(1 - 0.5 * dt); // tynt skall bremses litt av lufta
      p.addScaledVector(b.v, dt);
      const low = 0.05;
      if (p.y < low) {
        p.y = low;
        b.v.y = b.v.y < -1 ? -b.v.y * 0.3 : 0;
        b.v.x *= 0.6;
        b.v.z *= 0.6;
        b.w.multiplyScalar(0.45);
      }
      const dx = p.x - this.jar.x;
      const dz = p.z - this.jar.z;
      const d = Math.hypot(dx, dz) || 0.001;
      if (d < e && p.y < JAR.h * JAR.scale + 0.4) {
        p.x = this.jar.x + (dx / d) * e;
        p.z = this.jar.z + (dz / d) * e;
        b.v.x += (dx / d) * 0.6;
        b.v.z += (dz / d) * 0.6;
      }
      if (Math.abs(p.x) > half - 0.2) {
        p.x = Math.sign(p.x) * (half - 0.2);
        b.v.x *= -0.4;
      }
      p.z = clamp(p.z, -0.6, 4);
      const w = b.w.length();
      if (w > 0.01) b.mesh.quaternion.premultiply(this.dq.setFromAxisAngle(this.tmp.copy(b.w).divideScalar(w), w * dt));
      if (p.y < low + 0.02 && b.v.lengthSq() < 1.2) {
        b.mesh.quaternion.slerp(b.flat, Math.min(1, dt * 9));
        b.w.multiplyScalar(1 - Math.min(1, dt * 8));
        b.v.multiplyScalar(1 - Math.min(1, dt * 4));
        b.rest += dt;
      }
    }
  }
}
