import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHARD, broken, shards } from './shell.js';
import { Contact } from './contact.js';
import { halfNut, slope } from './world.js';

const CELL = 0.07;
const BACK = -1.2;
const DEEP = 82;
const REACH = 0.2; // omtrentlig radius på nøtta som lander oppå
const CHIP = 0.06; // og på en skallbit
const KERNELS = 220;
const HALVES = 74;
const HUSKS = 60;

const white = (g) => g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1), 3));

// Nøtter som har falt til ro. De regnes ikke lenger ut og sendes bare til skjermkortet når det kommer en ny,
// så gulvet kan fylles opp uten at det koster noe per bilderute. Haugens form ligger i et kart over høyden.
export class Heap {
  constructor(kernel, husk, half, size) {
    const plain = (m, vertexColors) => Object.assign(m.clone(), { clearcoat: 0, vertexColors });
    const make = (g, mat, count) => {
      const m = new THREE.InstancedMesh(g, mat, count);
      m.receiveShadow = true;
      m.frustumCulled = false;
      for (let i = 0; i < count; i++) m.setColorAt(i, new THREE.Color('#fff'));
      m.count = 0;
      m.next = 0;
      return m;
    };
    this.kernels = make(white(new THREE.SphereGeometry(size, 14, 9).scale(1, 0.93, 1)), plain(kernel, true), KERNELS);
    this.halves = make(halfNut(20, 5), plain(half, true), HALVES);
    const shell = Object.assign(plain(husk, true), { side: THREE.DoubleSide });
    this.husks = shards(5, 2).map(({ g }) => make(g, shell, HUSKS));
    this.all = [this.kernels, this.halves, ...this.husks];
    this.contact = new Contact(KERNELS + HALVES + HUSKS * 5);
    this.group = new THREE.Group().add(...this.all, this.contact.mesh);
    // Samme antall nøtter, men i biter, til glasset sprenges
    this.shapes = [[this.kernels.geometry, broken(false)], [this.halves.geometry, mergeGeometries([broken(false), broken(true)])]];
    this.m = new THREE.Matrix4();
    this.S = new THREE.Vector3();
    this.wide = 0;
    this.reset(5);
  }

  reset(half) {
    const wide = Math.ceil((half * 2) / CELL) + 2;
    if (wide !== this.wide) Object.assign(this, { wide, map: new Float32Array(wide * DEEP), top: new Float32Array(wide * DEEP) });
    this.map.fill(0);
    this.top.fill(0);
    this.half = half;
    this.size = 0;
    for (const m of this.all) m.count = m.next = 0;
    this.contact.spot.array.fill(0);
    this.contact.mesh.visible = false;
    this.smash(false);
  }

  smash(on) {
    [this.kernels, this.halves].forEach((m, i) => (m.geometry = this.shapes[i][on ? 1 : 0]));
  }

  // Hvor høyt midten av en nøtt må ligge for å hvile på haugen. 0 er tomt bord.
  rest(x, z, map = this.map) {
    if (!this.size) return 0;
    const u = Math.min(this.wide - 2, Math.max(0, (x + this.half) / CELL));
    const v = Math.min(DEEP - 2, Math.max(0, (z - BACK) / CELL));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const k = j * this.wide + i;
    const { wide } = this;
    return (map[k] * (1 - a) + map[k + 1] * a) * (1 - b) + (map[k + wide] * (1 - a) + map[k + wide + 1] * a) * b;
  }

  // Overflaten, for småbiter som lander
  ground(x, z) {
    return Math.max(slope(z), this.rest(x, z, this.top));
  }

  put(mesh, p, q, s, color, from, r) {
    const i = mesh.next;
    this.contact.spot.setXYZW(from + i, p.x, p.y, p.z, r);
    mesh.setMatrixAt(i, this.m.compose(p, q, this.S.setScalar(s)));
    mesh.setColorAt(i, color);
    mesh.next = (i + 1) % mesh.instanceMatrix.count;
    mesh.count = Math.max(mesh.count, i + 1);
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }

  // Er haugen full, tar nye nøtter plassen til de eldste, som ligger nederst
  add(h, half, s, color, husk) {
    this.put(half ? this.halves : this.kernels, h.p, h.q, s, color, half ? KERNELS : 0, h.r * 0.8);
    if (husk) husk.bits.forEach((b, k) => this.put(this.husks[k], b.p, b.q, husk.s, husk.color, KERNELS + HALVES + k * HUSKS, husk.s * SHARD));
    this.contact.mesh.visible = true;
    this.contact.mesh.geometry.instanceCount = this.contact.max;
    this.contact.spot.needsUpdate = true;
    if (++this.size > KERNELS + HALVES) return;
    const R = (h.r + REACH) * 0.92;
    const C = h.r + CHIP;
    const n = Math.ceil(R / CELL);
    const ci = Math.round((h.p.x + this.half) / CELL);
    const cj = Math.round((h.p.z - BACK) / CELL);
    for (let j = Math.max(0, cj - n); j <= Math.min(DEEP - 1, cj + n); j++) {
      for (let i = Math.max(0, ci - n); i <= Math.min(this.wide - 1, ci + n); i++) {
        const d2 = (i * CELL - this.half - h.p.x) ** 2 + (j * CELL + BACK - h.p.z) ** 2;
        if (d2 >= R * R) continue;
        const k = j * this.wide + i;
        this.map[k] = Math.max(this.map[k], h.p.y + Math.sqrt(R * R - d2));
        if (d2 < C * C) this.top[k] = Math.max(this.top[k], h.p.y + Math.sqrt(C * C - d2) - CHIP);
      }
    }
  }
}
