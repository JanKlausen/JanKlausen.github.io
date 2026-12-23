import * as THREE from 'three';
import { fall, fling, launch } from './shell.js';
import { JAR } from './world.js';
import { clamp, lerp, rng, smooth } from './util.js';

const TAU = Math.PI * 2;
const TOP = JAR.h + 0.1;
const HIT = { a: -1.15, y: 1.05 }; // punktet på glasset som vender mot kameraet når det ristes

const radius = (y) => (y < 0.17 ? JAR.r - 0.16 + Math.sqrt(Math.max(0, 0.16 ** 2 - (0.17 - y) ** 2)) : lerp(JAR.r, JAR.neck, smooth(JAR.h - 0.3, JAR.h - 0.06, y)));
const onGlass = (a, y, out = 0) => new THREE.Vector3(Math.sin(a) * (radius(y) + out), y, Math.cos(a) * (radius(y) + out));

// Deler glassveggen i skår: tettest der slaget treffer. Regnes ut på veggen brettet ut, med vinkel bortover.
function cells(count) {
  const r = rng(14);
  const seeds = Array.from({ length: count }, (_, i) => {
    if (i > count * 0.5) return [r() * TAU, 0.05 + r() * (TOP - 0.1)];
    const d = 0.08 + 0.75 * r();
    const a = r() * TAU;
    return [HIT.a + Math.cos(a) * d, clamp(HIT.y + Math.sin(a) * d, 0.05, TOP - 0.05)];
  });
  const all = seeds.flatMap(([a, y], i) => [-1, 0, 1, 2].map((k) => ({ a: a + k * TAU, y, i })));
  return seeds.map(([a, y], i) => {
    let poly = [[a - 1.5, 0, -1], [a + 1.5, 0, -1], [a + 1.5, TOP, -1], [a - 1.5, TOP, -1]];
    for (const o of all) {
      if (o.a === a && o.y === y) continue;
      const nx = o.a - a;
      const ny = o.y - y;
      const m = (nx * (o.a + a) + ny * (o.y + y)) / 2;
      const next = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length];
        const dp = p[0] * nx + p[1] * ny - m;
        const dq = q[0] * nx + q[1] * ny - m;
        // Det tredje tallet er naboen på den andre siden av kanten som starter i punktet
        const cut = (n) => [lerp(p[0], q[0], dp / (dp - dq)), lerp(p[1], q[1], dp / (dp - dq)), n];
        if (dp <= 0) next.push(p);
        if (dp <= 0 && dq > 0) next.push(cut(o.i));
        if (dp > 0 && dq <= 0) next.push(cut(p[2]));
      });
      poly = next;
      if (poly.length < 3) break;
    }
    return { i, a, y, poly };
  }).filter((c) => c.poly.length > 2);
}

const split = (p, q) => {
  const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.12));
  return Array.from({ length: n }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]);
};

function piece({ a, y, poly }) {
  const rim = poly.flatMap((p, k) => split(p, poly[(k + 1) % poly.length]));
  const centre = onGlass(a, y);
  const pos = [];
  const nor = [];
  const col = [];
  const put = (v, n, c) => {
    pos.push(v.x - centre.x, v.y - centre.y, v.z - centre.z);
    nor.push(n.x, n.y, n.z);
    col.push(...c);
  };
  const face = [0.8, 0.9, 0.86, 0.2];
  const edge = [0.36, 0.56, 0.47, 0.85];
  const mid = rim.map(([u, v]) => [lerp(a, u, 0.5), lerp(y, v, 0.5)]);
  const out = (u) => new THREE.Vector3(Math.sin(u), 0, Math.cos(u));
  const vert = ([u, v]) => put(onGlass(u, v), out(u), face);
  rim.forEach((p, k) => {
    const j = (k + 1) % rim.length;
    [[a, y], mid[k], mid[j], mid[k], p, rim[j], mid[k], rim[j], mid[j]].forEach(vert);
    // Bruddkanten er grønnlig, som på ekte glass
    const n = onGlass(...p).sub(centre).normalize();
    const [A, B] = [p, rim[j]];
    for (const [q, d] of [[A, 0], [A, -0.045], [B, 0], [B, 0], [A, -0.045], [B, -0.045]]) put(onGlass(q[0], q[1], d), n, edge);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return { g, centre, n: out(a) };
}

// Sprekkene følger skårenes kanter og brer seg fra slaget
function cracks(list) {
  const lines = [];
  for (const { i, poly } of list) poly.forEach((p, k) => p[2] > i && lines.push([p, poly[(k + 1) % poly.length]]));
  const far = ([p, q]) => Math.hypot((p[0] + q[0]) / 2 - HIT.a, (p[1] + q[1]) / 2 - HIT.y);
  const turn = (l) => Math.round((HIT.a - l[0][0]) / TAU) * TAU;
  lines.forEach((l) => { const t = turn(l); l[0] = [l[0][0] + t, l[0][1]]; l[1] = [l[1][0] + t, l[1][1]]; });
  lines.sort((a, b) => far(a) - far(b));
  const pos = [];
  const col = [];
  const reach = [];
  for (const l of lines) {
    const [p, q] = l;
    const pts = [...split(p, q), q];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [sx, sy] = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    for (let k = 0; k + 1 < pts.length; k++) {
      // En mørk strek med en lys ved siden av, så den synes både mot nøtter og bakgrunn
      for (const [from, to, c] of [[-0.007, 0.002, [0.2, 0.3, 0.26, 0.75]], [0.002, 0.009, [1, 1, 1, 0.9]]]) {
        const v = (e, o) => onGlass(e[0] + sx * o, e[1] + sy * o, 0.003);
        for (const w of [v(pts[k], from), v(pts[k + 1], from), v(pts[k], to), v(pts[k], to), v(pts[k + 1], from), v(pts[k + 1], to)]) {
          pos.push(w.x, w.y, w.z);
          col.push(...c);
        }
      }
    }
    reach.push([far(l), pos.length / 3]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = 4;
  mesh.visible = false;
  return { mesh, reach };
}

// Rister man lenge, sprekker glasset og går i knas
export class Smash {
  constructor({ scene, gift, body, lid, tags, treats, rattle, jarPos, env, sound }) {
    Object.assign(this, { scene, gift, body, lid, treats, rattle, jar: jarPos, sound });
    this.rand = rng(77);
    const list = cells(46);
    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMap: env, envMapIntensity: 1.3,
    });
    this.group = new THREE.Group();
    this.bits = list.map((c) => {
      const { g, centre, n } = piece(c);
      const mesh = new THREE.Mesh(g, mat);
      mesh.renderOrder = 2;
      mesh.scale.setScalar(JAR.scale);
      this.group.add(mesh);
      return this.thing(mesh, centre, n, 0.035);
    });
    this.lines = cracks(list);
    gift.add(this.lines.mesh);
    this.papers = tags.map((tag, i) => {
      const paper = tag.material.clone();
      paper.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(tag.geometry.clone().translate(0, 0, -JAR.r), paper);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.scale.setScalar(JAR.scale);
      this.group.add(mesh);
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * Math.PI);
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
      return Object.assign(this.thing(mesh, n.clone().multiplyScalar(JAR.r).setY(tag.position.y), n, 0.42), { turn });
    });
    this.cap = this.thing(lid, new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.01);
    this.dir = new THREE.Vector3();
    this.to = new THREE.Vector3();
    scene.add(this.group);
    this.reset();
  }

  thing(mesh, centre, n, low) {
    return { mesh, p: mesh.position, q: mesh.quaternion, centre, n, low, v: new THREE.Vector3(), w: new THREE.Vector3(), flat: new THREE.Quaternion(), rest: 0 };
  }

  reset() {
    this.done = false;
    this.age = 0;
    this.jar.gone = false;
    this.group.visible = false;
    this.body.visible = true;
    this.lid.scale.setScalar(1);
    this.crack(0);
  }

  // Tegner alt som ellers er skjult en gang mens siden lastes, så telefonen ikke må stoppe opp for det senere
  warm(draw) {
    const parts = [...this.treats.splinters.flatMap((s) => s.parts.map((p) => p.mesh)), ...this.treats.heap.all];
    this.group.visible = this.lines.mesh.visible = true;
    for (const m of parts) m.count = 1;
    draw();
    for (const m of parts) m.count = 0;
    this.reset();
  }

  // Hvor langt sprekkene har nådd, fra 0 til 1
  crack(k) {
    const { mesh, reach } = this.lines;
    mesh.visible = k > 0 && !this.done;
    if (!mesh.visible) return;
    let n = 0;
    for (const [far, count] of reach) if (k > 0.99 || far < 2.4 * k ** 1.7) n = count;
    mesh.geometry.setDrawRange(0, n);
  }

  // Opp på haugen, hvis det ligger nøtter der
  lift(to) {
    to.y += this.treats.heap.ground(to.x, to.z);
    return to;
  }

  // Et sted på bordet
  spot() {
    const r = this.rand;
    this.to.set((r() * 2 - 1) * (this.treats.half - 0.25), 0.03, -0.4 + r() * 4.2);
    return this.lift(this.to);
  }

  burst(camera) {
    const { gift, treats, rattle, rand: r, dir } = this;
    this.done = true;
    this.age = 0;
    this.jar.gone = true;
    this.crack(0);
    this.body.visible = false;
    this.group.visible = true;
    gift.updateMatrixWorld();
    const mid = gift.localToWorld(new THREE.Vector3(0, 0.8, 0));
    this.view = camera.position.clone().sub(mid).normalize();
    for (const b of this.bits) {
      b.p.copy(b.centre);
      gift.localToWorld(b.p);
      b.q.copy(gift.quaternion);
      fling(b, r);
      b.w.multiplyScalar(0.7);
      dir.copy(b.p).sub(mid).normalize();
      b.away = r() < 0.3 && dir.dot(this.view) > 0;
      b.mesh.visible = true;
      // Noen skår flyr forbi kameraet, resten ender på bordet
      if (b.away) b.v.copy(dir).multiplyScalar(1.5 + r() * 2).addScaledVector(this.view, 7 + r() * 5);
      else launch(b, dir, this.spot(), 0.9 + r() * 0.8, 0.7 + r() * 1.3);
      b.land = () => this.sound.tinkle(0.3 + r() * 0.7, b.p.x / treats.half);
    }
    // Lenger frem når gulvet er fullt, så de ikke havner bak haugen
    const front = treats.heap.size > 40 ? 1.2 : 0;
    this.papers.forEach((b, i) => {
      b.p.copy(b.centre);
      gift.localToWorld(b.p);
      b.q.copy(gift.quaternion).multiply(b.turn);
      b.n = new THREE.Vector3(0, 0, 1);
      fling(b, r);
      b.w.multiplyScalar(0.25);
      // Etikettene daler ned og blir stående på skrå, så de kan leses
      b.flat.setFromEuler(new THREE.Euler(-0.75, i ? -0.25 : 0.3, 0, 'YXZ'));
      launch(b, dir.copy(b.p).sub(mid).normalize(), this.lift(this.to.set(i ? 0.95 : -0.95, b.low, (i ? 1.5 : 2.1) + front)), 2.1 + i * 0.3, 0.8, 4.5);
    });
    const { cap } = this;
    this.scene.attach(this.lid);
    fling(cap, r);
    cap.w.set(5, 1, 3);
    cap.flat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.6);
    launch(cap, dir.set(0, 1, 0), this.lift(this.to.set(0.35, cap.low, 0.3 + front * 2)), 1.7, 0.5);
    cap.land = () => this.sound.effect('lokk', { vol: 0.8 });

    // Bitene av nøttene i glasset spres
    while (rattle.left) rattle.crush();
    rattle.follow();
    rattle.shade(true);
    for (const { bits } of rattle.items) {
      const to = this.spot().clone();
      for (const b of bits) {
        b.held = false;
        b.rest = 0;
        dir.copy(b.p).sub(mid).normalize().multiplyScalar(0.6).add(this.view.clone().multiplyScalar(r() * 0.8));
        this.to.copy(to);
        this.to.x = clamp(to.x + (r() - 0.5) * 1.3, 0.2 - treats.half, treats.half - 0.2);
        this.to.y = 0.03;
        this.to.z = clamp(to.z + (r() - 0.5) * 1.1, -0.5, 3.9);
        launch(b, dir, this.lift(this.to), 0.8 + r() * 0.8, 0.5 + r() * 1.3);
      }
    }
  }

  // Alt går sakte et øyeblikk mens glasset åpner seg
  pace() {
    return this.done ? lerp(0.12, 1, smooth(0.12, 0.75, this.age)) : 1;
  }

  // dt er allerede bremset av pace()
  step(dt, real, camera) {
    if (!this.done) return;
    this.age += real;
    const { treats } = this;
    for (const b of this.bits) {
      if (b.away) {
        b.p.addScaledVector(b.v, dt);
        b.v.y -= 4 * dt;
        const w = b.w.length();
        b.mesh.rotateOnWorldAxis(this.dir.copy(b.w).divideScalar(w), w * dt);
        if (this.dir.copy(camera.position).sub(b.p).dot(this.view) < 0.4) b.mesh.visible = b.away = false, (b.rest = 9);
      } else if (b.rest <= 0.8) fall(b, dt, treats.half, this.jar, b.low);
    }
    for (const b of [...this.papers, this.cap]) if (b.rest <= 0.8) fall(b, dt, treats.half, this.jar, b.low);
    // Trykkbølgen tar nøttene på bordet, de nærmeste først
    if (this.age > 0.7) treats.heap.smash(true);
    if (this.age < 2) for (const h of treats.items) if (Math.hypot(h.p.x - this.jar.x, h.p.z - this.jar.z) < (this.age - 0.45) * 9) treats.crush(h);
  }

  kick(power) {
    for (const b of this.bits) {
      if (b.fly || b.away || b.rest > 8) continue;
      const k = power * Math.random();
      b.v.set((Math.random() - 0.5) * k, 2.2 * k, (Math.random() - 0.5) * k);
      b.rest = 0;
    }
  }
}
