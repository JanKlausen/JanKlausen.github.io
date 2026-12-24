import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { JAR } from './world.js';
import { clamp, rng, smooth } from './util.js';

const R = 0.95;
const THICK = 0.13;
const UP = new THREE.Vector3(0, 1, 0);

const HUSK = { radius: R, thick: THICK, inside: [1.15, 1.2, 1.2], edge: [1.35, 1.4, 1.35] };

// Et nøtteskall delt i ujevne biter som passer helt sammen til det sprekker.
// Er skallet nesten like tykt som radien, blir det kiler av en hel nøtt.
export function shards(count, detail, { radius, thick, inside, edge } = HUSK) {
  const r = rng(21);
  const seeds = Array.from({ length: count }, (_, i) => {
    const y = 1 - ((i + 0.5) / count) * 2;
    const a = i * 2.39996 + (r() - 0.5) * 0.9;
    const k = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(a) * k, y + (r() - 0.5) * 0.25, Math.sin(a) * k).normalize();
  });
  const ball = new THREE.IcosahedronGeometry(1, detail).attributes.position;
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
    centre.normalize().multiplyScalar(radius - thick / 2);
    const put = (v, rad, n, u, c) => {
      pos.push(v.x * rad - centre.x, v.y * rad - centre.y, v.z * rad - centre.z);
      nor.push(n.x, n.y, n.z);
      uv.push(...u);
      col.push(...c);
    };
    const edges = new Map();
    const plain = [0.75, 0.9];
    for (const t of tris) {
      // Samme kart som på den hele kula
      const us = t.map((v) => [(Math.atan2(v.z, -v.x) / (Math.PI * 2) + 1) % 1, 1 - Math.acos(clamp(v.y, -1, 1)) / Math.PI]);
      if (Math.max(...us.map((u) => u[0])) - Math.min(...us.map((u) => u[0])) > 0.5) us.forEach((u) => u[0] < 0.5 && (u[0] += 1));
      t.forEach((v, i) => put(v, radius, v, us[i], [1, 1, 1]));
      [2, 1, 0].forEach((i) => put(t[i], radius - thick, t[i].clone().negate(), plain, inside));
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
      const q = [[a, radius], [a, radius - thick], [b, radius], [b, radius], [a, radius - thick], [b, radius - thick]];
      for (const [v, rad] of q) put(v, rad, n, plain, edge);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return { g, centre };
  });
}

function shellMaterial(material) {
  const mat = material.clone();
  mat.vertexColors = true;
  mat.side = THREE.DoubleSide;
  return mat;
}

const dq = new THREE.Quaternion();
const tmp = new THREE.Vector3();

// En bit har plass p, dreining q, fart v, spinn w og retning ut fra nøtta n.
export function fling(b, r) {
  b.w.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(26);
  // Blir liggende som små skåler eller hvelv
  b.flat.setFromUnitVectors(b.n, tmp.set((r() - 0.5) * 0.5, r() > 0.45 ? -1 : 1, (r() - 0.5) * 0.5).normalize());
  b.flat.premultiply(dq.setFromAxisAngle(UP, r() * 6));
  b.rest = 0;
}

// Fra glasset sprenges til biten når bordet: først rett ut, så i en bue til et bestemt sted
export function launch(b, dir, to, time, reach, g = 11) {
  b.fly = { from: b.p.clone(), to: to.clone(), dir: dir.clone().multiplyScalar(reach), time, up: (g / 2) * time - (b.p.y - to.y) / time, g, t: 0 };
}

export function fall(b, dt, half, jar, flat) {
  if (b.held) return; // inni glasset, flyttes derfra
  const low = flat + (jar.heap?.ground(b.p.x, b.p.z) ?? 0);
  const { p, q, v, w, fly } = b;
  if (fly) {
    const t = (fly.t = Math.min(fly.time, fly.t + dt));
    const k = t / fly.time;
    p.lerpVectors(fly.from, fly.to, k);
    p.y = fly.from.y + fly.up * t - (fly.g / 2) * t * t;
    p.addScaledVector(fly.dir, (1 - Math.exp(-9 * t)) * (1 - smooth(0.45, 1, k)));
    p.y = Math.max(low, p.y);
    const spin = w.length();
    if (spin > 0.01) q.premultiply(dq.setFromAxisAngle(tmp.copy(w).divideScalar(spin), spin * dt));
    if (k < 1) return;
    b.fly = null;
    b.land?.();
    v.subVectors(fly.to, fly.from).multiplyScalar(0.25 / fly.time);
    v.y = 1 + (fly.g / 11) * 0.8;
    w.multiplyScalar(0.5);
    return;
  }
  const e = JAR.r * JAR.scale + 0.16;
  v.y -= 11 * dt;
  v.multiplyScalar(1 - 0.5 * dt); // tynt skall bremses litt av lufta
  p.addScaledVector(v, dt);
  if (p.y < low) {
    p.y = low;
    v.y = v.y < -1 ? -v.y * 0.3 : 0;
    v.x *= 0.6;
    v.z *= 0.6;
    w.multiplyScalar(0.45);
  }
  const dx = p.x - jar.x;
  const dz = p.z - jar.z;
  const d = Math.hypot(dx, dz) || 0.001;
  if (!jar.gone && d < e && p.y < JAR.h * JAR.scale + 0.4) {
    p.x = jar.x + (dx / d) * e;
    p.z = jar.z + (dz / d) * e;
    v.x += (dx / d) * 0.6;
    v.z += (dz / d) * 0.6;
  }
  if (Math.abs(p.x) > half - 0.2) {
    p.x = Math.sign(p.x) * (half - 0.2);
    v.x *= -0.4;
  }
  p.z = clamp(p.z, -0.6, 4);
  const spin = w.length();
  if (spin > 0.01) q.premultiply(dq.setFromAxisAngle(tmp.copy(w).divideScalar(spin), spin * dt));
  if (p.y < low + 0.02 && v.lengthSq() < 1.2) {
    q.slerp(b.flat, Math.min(1, dt * 9));
    w.multiplyScalar(1 - Math.min(1, dt * 8));
    v.multiplyScalar(1 - Math.min(1, dt * 4));
    b.rest += dt;
  }
}

// Skallet på nøtta over i-en
export class Shell {
  constructor(material, jarPos) {
    const mat = shellMaterial(material);
    this.jar = jarPos;
    this.group = new THREE.Group();
    this.rand = rng(9);
    this.bits = shards(12, 14).map(({ g, centre }) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      return {
        mesh, p: mesh.position, q: mesh.quaternion, centre, n: centre.clone().normalize(), v: new THREE.Vector3(), w: new THREE.Vector3(),
        flat: new THREE.Quaternion(), rest: 0,
      };
    });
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
      const out = tmp.copy(b.n).applyQuaternion(nut.quaternion);
      const k = 3.4 + r() * 2.6;
      b.v.copy(out).multiplyScalar(k);
      b.v.y += 2.2 + r() * 1.6;
      b.v.z = Math.abs(b.v.z) * 0.8 + 0.6 + r() * 1.5;
      fling(b, r);
    }
  }

  spots(contact) {
    if (this.free) for (const b of this.bits) contact.add(b.p, b.mesh.scale.x * 0.35);
  }

  step(dt, half) {
    if (!this.free) return;
    for (const b of this.bits) if (b.rest <= 0.8) fall(b, dt, half, this.jar, 0.05);
  }
}

export const SHARD = 0.5; // hvor stor flekk en skallbit setter på bordet, i forhold til nøtta
const SMALL = 0.88 / R; // nøttene på bordet har radius 0.88 i modellen

// Biter av mange nøtter på en gang. Alle nøtter går i de samme bitene, dreid ulikt.
export class Splinters {
  constructor(material, count, jarPos, parts, { size = 1, low, radius = R }) {
    const mat = shellMaterial(material);
    this.jar = jarPos;
    this.size = size;
    this.radius = radius;
    this.low = low;
    this.rand = rng(33);
    this.group = new THREE.Group();
    const white = new THREE.Color('#fff');
    this.parts = parts.map(({ g, centre }) => {
      const mesh = new THREE.InstancedMesh(g, mat, count);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      for (let i = 0; i < count; i++) mesh.setColorAt(i, white);
      this.group.add(mesh);
      return { mesh, centre, n: centre.clone().normalize() };
    });
    this.nuts = Array.from({ length: count }, () => null);
    this.m = new THREE.Matrix4();
    this.S = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.nuts.fill(null);
    this.moved = this.changed = true;
  }

  // Biter inni glasset har ikke noe med skyggene å gjøre
  shade(on) {
    for (const { mesh } of this.parts) mesh.castShadow = mesh.receiveShadow = on;
  }

  clear(slot) {
    if (!this.nuts[slot]) return;
    this.nuts[slot] = null;
    this.moved = this.changed = true;
  }

  // power fra 0 til 1 er hvor hardt nøtta traff
  burst(slot, { p, q, v }, size, color, power) {
    const r = this.rand;
    const s = size * this.size;
    const bits = this.parts.map(({ centre, n }) => {
      const b = {
        n, R: this.radius * s, off: centre.length() * s, p: centre.clone().multiplyScalar(s).applyQuaternion(q).add(p), q: q.clone(), v: new THREE.Vector3(), w: new THREE.Vector3(), flat: new THREE.Quaternion(), rest: 0,
      };
      b.v.copy(n).applyQuaternion(q).multiplyScalar((1.1 + r() * 1.3) * (0.5 + power));
      b.v.y = Math.abs(b.v.y) * 0.6 + (0.9 + r() * 1.6) * (0.5 + power);
      b.v.x += v.x * 0.5;
      b.v.z += v.z * 0.5;
      fling(b, r);
      return b;
    });
    this.nuts[slot] = { s, bits, color: color.clone() };
    this.moved = this.changed = true;
    return bits;
  }

  kick(power) {
    for (const nut of this.nuts) {
      if (!nut) continue;
      for (const b of nut.bits) {
        if (b.held || b.fly || b.p.y > 0.1 + this.jar.heap.ground(b.p.x, b.p.z)) continue;
        const k = power * (0.3 + Math.random() * 0.7);
        b.v.set((Math.random() - 0.5) * 1.4 * k, 2.4 * k, (Math.random() - 0.5) * k);
        b.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12 * k);
        b.rest = 0;
      }
    }
  }

  spots(contact) {
    for (const nut of this.nuts) if (nut) for (const b of nut.bits) if (!b.held) contact.add(b.p, nut.s * SHARD);
  }

  step(dt, half) {
    for (const nut of this.nuts) {
      if (!nut) continue;
      for (const b of nut.bits) {
        if (b.rest > 0.8) continue;
        fall(b, dt, half, this.jar, nut.s * this.low);
        this.moved = true;
      }
    }
  }

  draw() {
    if (!this.moved) return false;
    this.moved = false;
    let n = 0;
    for (const nut of this.nuts) {
      if (!nut) continue;
      this.parts.forEach(({ mesh }, k) => {
        const b = nut.bits[k];
        mesh.setMatrixAt(n, this.m.compose(b.p, b.q, this.S.setScalar(nut.s)));
        if (this.changed) mesh.setColorAt(n, nut.color);
      });
      n++;
    }
    for (const { mesh } of this.parts) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (this.changed) mesh.instanceColor.needsUpdate = true;
    }
    this.changed = false;
    return true;
  }
}

const KERNEL = { radius: 0.66, thick: 0.63, inside: [1, 1, 1], edge: [1.07, 1.06, 1.04] };

// En knust nøtt i ett stykke, til haugen på gulvet
export function broken(husk) {
  const g = mergeGeometries(shards(3, 1, husk ? HUSK : KERNEL).map(({ g: part, centre }) =>
    part.clone().translate(centre.x * 1.7, centre.y * 0.6 - 0.25, centre.z * 1.7)));
  if (husk) {
    const c = g.attributes.color;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.3, c.getY(i) * 0.12, c.getZ(i) * 0.045);
  }
  return g;
}

// Skallet fra nøttene som treffer bordet
export const husks = (material, count, jarPos) => new Splinters(material, count, jarPos, shards(5, 5), { size: SMALL, low: 0.16 });

// Selve nøttene når de knuses: fire kiler og litt smuler
export function chunks(material, count, jarPos) {
  const parts = shards(4, 4, KERNEL);
  for (const [x, y, z, size] of [[0.3, 0.2, 0.25, 0.15], [-0.25, -0.2, 0.3, 0.11]]) {
    const g = new THREE.IcosahedronGeometry(size, 0).scale(1, 0.7, 1.2);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1.05), 3));
    parts.push({ g, centre: new THREE.Vector3(x, y, z) });
  }
  return new Splinters(material, count, jarPos, parts, { low: 0.17 });
}

// Nøttene i glasset regnes ut og tegnes hele tiden mens telefonen ristes, så de går bare i halve skall
// og halve kjerner, med enklere overflate
export function halves(husk, kernel, count, jarPos) {
  const plain = (m) => Object.assign(m.clone(), { clearcoat: 0 });
  return {
    husks: new Splinters(plain(husk), count, jarPos, shards(2, 4), { size: SMALL, low: 0.3 }),
    chunks: new Splinters(plain(kernel), count, jarPos, shards(2, 4, KERNEL), { low: 0.25, radius: KERNEL.radius }),
  };
}
